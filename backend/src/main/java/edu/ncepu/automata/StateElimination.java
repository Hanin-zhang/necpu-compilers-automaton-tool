package edu.ncepu.automata;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** 将已校验的自动机扩展成单入口、单出口的广义 NFA，再逐个消除原状态。 */
public final class StateElimination {
    public record Result(String expression, List<String> eliminationOrder) {}

    // 缺失的边代表 ∅。仅在优先级要求时加括号，转义过的元字符仍然是原子。
    private enum Precedence { UNION, CONCAT, STAR, ATOM }
    private record Label(String text, Precedence precedence) {
        private static final Label EPSILON = new Label(Automaton.EPSILON, Precedence.ATOM);

        Label {
            if (text.length() > 1_000_000) {
                throw new InvalidAutomaton("matrix", "状态消除产生的正规式过长，请先尝试最小化");
            }
        }

        String in(Precedence outer) {
            return precedence.compareTo(outer) < 0 ? "(" + text + ")" : text;
        }

        Label union(Label other) {
            if (equals(other)) return this;
            if (equals(EPSILON) && other.precedence == Precedence.STAR) return other;
            if (other.equals(EPSILON) && precedence == Precedence.STAR) return this;
            return new Label(text + "|" + other.text, Precedence.UNION);
        }

        Label then(Label other) {
            if (equals(EPSILON)) return other;
            if (other.equals(EPSILON)) return this;
            return new Label(in(Precedence.CONCAT) + other.in(Precedence.CONCAT), Precedence.CONCAT);
        }

        Label star() {
            if (equals(EPSILON) || precedence == Precedence.STAR) return this;
            return new Label(in(Precedence.STAR) + "*", Precedence.STAR);
        }
    }

    private static final class Node {
        final String name;
        final Set<Node> incoming = new LinkedHashSet<>();
        final Map<Node, Label> outgoing = new LinkedHashMap<>();

        Node(String name) {
            this.name = name;
        }

        void link(Node target, Label label) {
            target.incoming.add(this);
            outgoing.merge(target, label, Label::union);
        }

        long cost() {
            int loop = outgoing.containsKey(this) ? 1 : 0;
            return (long) (incoming.size() - loop) * (outgoing.size() - loop);
        }

        void eliminate() {
            Label loop = outgoing.remove(this);
            incoming.remove(this);
            Label repeat = loop == null ? Label.EPSILON : loop.star();
            for (Node from : incoming) {
                Label left = from.outgoing.remove(this);
                for (var edge : outgoing.entrySet()) {
                    Node to = edge.getKey();
                    Label right = edge.getValue();
                    // Rᵢⱼ ← Rᵢⱼ | Rᵢₖ (Rₖₖ)* Rₖⱼ。含 ε 直通边时可化简 ε | RR* 或 ε | R*R。
                    if (Label.EPSILON.equals(from.outgoing.get(to))
                            && ((left.equals(loop) && right.equals(Label.EPSILON))
                            || (left.equals(Label.EPSILON) && right.equals(loop)))) {
                        from.link(to, repeat);
                    } else {
                        from.link(to, left.then(repeat).then(right));
                    }
                }
            }
            for (Node to : outgoing.keySet()) to.incoming.remove(this);
        }
    }

    public Result convert(Automaton machine) {
        var nodes = new LinkedHashMap<String, Node>();
        for (String state : machine.states()) nodes.put(state, new Node(state));
        // 用对象身份区分辅助状态，与任何用户状态名都不会冲突。
        var start = new Node(null);
        var end = new Node(null);
        start.link(nodes.get(machine.startState()), Label.EPSILON);
        for (String state : machine.acceptStates()) nodes.get(state).link(end, Label.EPSILON);
        for (var row : machine.matrix().entrySet()) {
            for (var cell : row.getValue().entrySet()) {
                if (cell.getValue().isEmpty()) continue;
                var label = cell.getKey().equals(Automaton.EPSILON) ? Label.EPSILON
                        : new Label(RegexParser.literal(cell.getKey()), Precedence.ATOM);
                for (String target : cell.getValue()) nodes.get(row.getKey()).link(nodes.get(target), label);
            }
        }

        // 只保留从统一入口可达且能到达统一出口的状态，避免展开死路径。
        var useful = reachable(start, false);
        useful.retainAll(reachable(end, true));
        if (!useful.contains(end)) return new Result("∅", List.of());
        for (Node node : useful) {
            node.incoming.retainAll(useful);
            node.outgoing.keySet().retainAll(useful);
        }
        var remaining = new ArrayList<>(nodes.values());
        remaining.retainAll(useful);
        var order = new ArrayList<String>();
        while (!remaining.isEmpty()) {
            // 优先消除新路径组合少的状态，代价相同时沿用输入顺序。
            Node next = remaining.stream().min(Comparator.comparingLong(Node::cost)).orElseThrow();
            next.eliminate();
            remaining.remove(next);
            order.add(next.name);
        }
        return new Result(start.outgoing.get(end).text(), order);
    }

    private Set<Node> reachable(Node root, boolean backwards) {
        var reached = new LinkedHashSet<Node>();
        var queue = new ArrayDeque<Node>();
        reached.add(root);
        queue.add(root);
        while (!queue.isEmpty()) {
            var node = queue.remove();
            for (var next : backwards ? node.incoming : node.outgoing.keySet()) {
                if (reached.add(next)) queue.add(next);
            }
        }
        return reached;
    }
}
