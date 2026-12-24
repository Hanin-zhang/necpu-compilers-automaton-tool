package edu.ncepu.automata;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

import static edu.ncepu.automata.Automaton.EPSILON;

/** 对已校验的自动机执行子集构造，按广度优先的发现顺序编号。 */
public final class SubsetConstruction {
    // 闭包可通过 subsets.get(target) 得到，不必在每一步重复存储。
    public record Step(String source, String symbol, Set<String> moved, String target, boolean discovered) {}
    public record Result(Automaton dfa, Map<String, Set<String>> subsets, List<Step> steps) {}

    public Result convert(Automaton nfa) {
        var ids = new HashMap<Set<String>, String>();
        var subsets = new LinkedHashMap<String, Set<String>>();
        var pending = new ArrayDeque<String>();
        var accepting = new LinkedHashSet<String>();
        var matrix = new LinkedHashMap<String, Map<String, Set<String>>>();
        var steps = new ArrayList<Step>();

        var initial = closure(nfa, Set.of(nfa.startState()));
        ids.put(initial, "D0");
        subsets.put("D0", initial);
        pending.add("D0");

        while (!pending.isEmpty()) {
            String source = pending.remove();
            var members = subsets.get(source);
            if (!Collections.disjoint(members, nfa.acceptStates())) {
                accepting.add(source);
            }
            var row = new LinkedHashMap<String, Set<String>>();
            for (String symbol : nfa.alphabet()) {
                var moved = move(nfa, members, symbol);
                var destination = closure(nfa, moved);
                String target = ids.get(destination);
                boolean discovered = target == null;
                if (discovered) {
                    // 只有确实可达时才创建空集。处理空集时，每个符号都会回到空集本身。
                    if ((ids.size() + 1L) * nfa.alphabet().size() > AutomatonValidator.MAX_CELLS) {
                        throw new InvalidAutomaton("matrix", "确定化结果超过 " + AutomatonValidator.MAX_CELLS
                                + " 个单元格，请减少状态或符号");
                    }
                    target = "D" + ids.size();
                    ids.put(destination, target);
                    subsets.put(target, destination);
                    pending.add(target);
                }
                row.put(symbol, Set.of(target));
                steps.add(new Step(source, symbol, moved, target, discovered));
            }
            matrix.put(source, row);
        }

        var dfa = new Automaton(List.copyOf(subsets.keySet()), nfa.alphabet(), "D0", accepting, matrix);
        return new Result(dfa, subsets, steps);
    }

    private Set<String> move(Automaton nfa, Set<String> states, String symbol) {
        var targets = new TreeSet<String>();
        for (String state : states) {
            targets.addAll(nfa.matrix().get(state).get(symbol));
        }
        return targets;
    }

    private Set<String> closure(Automaton nfa, Set<String> seeds) {
        var reached = new TreeSet<>(seeds);
        var queue = new ArrayDeque<>(seeds);
        while (!queue.isEmpty()) {
            var row = nfa.matrix().get(queue.remove());
            for (String next : row.getOrDefault(EPSILON, Set.of())) {
                if (reached.add(next)) queue.add(next);
            }
        }
        return Collections.unmodifiableSet(reached);
    }
}
