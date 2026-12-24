package edu.ncepu.automata;

import java.util.ArrayDeque;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static edu.ncepu.automata.Automaton.EPSILON;

/** 每个片段只有一个入口和出口，只有最终片段的出口标记为终态。 */
public final class ThompsonConstruction {
    private record Fragment(String start, String end) {}

    public static Automaton convert(String expression) {
        var graph = new ThompsonConstruction();
        var stack = new ArrayDeque<Fragment>();
        for (var token : RegexParser.parse(expression)) {
            switch (token.kind()) {
                case SYMBOL, EPSILON, EMPTY -> {
                    var atom = graph.fragment();
                    if (token.kind() == RegexParser.Kind.SYMBOL) {
                        graph.alphabet.add(token.symbol());
                        graph.edge(atom.start(), token.symbol(), atom.end());
                    } else if (token.kind() == RegexParser.Kind.EPSILON) {
                        graph.edge(atom.start(), EPSILON, atom.end());
                    }
                    // ∅ 的入口和出口之间没有路径。
                    stack.push(atom);
                }
                case CONCAT -> {
                    var right = stack.pop();
                    var left = stack.pop();
                    graph.edge(left.end(), EPSILON, right.start());
                    stack.push(new Fragment(left.start(), right.end()));
                }
                case UNION -> {
                    var right = stack.pop();
                    var left = stack.pop();
                    var union = graph.fragment();
                    graph.edge(union.start(), EPSILON, left.start(), right.start());
                    graph.edge(left.end(), EPSILON, union.end());
                    graph.edge(right.end(), EPSILON, union.end());
                    stack.push(union);
                }
                case STAR -> {
                    var body = stack.pop();
                    var star = graph.fragment();
                    graph.edge(star.start(), EPSILON, body.start(), star.end());
                    graph.edge(body.end(), EPSILON, body.start(), star.end());
                    stack.push(star);
                }
                case OPEN -> throw new IllegalStateException("后缀序列含未处理的括号");
            }
        }
        var result = stack.pop();
        var nfa = new Automaton(List.copyOf(graph.rows.keySet()), List.copyOf(graph.alphabet),
                result.start(), Set.of(result.end()), graph.rows);
        return new AutomatonValidator().validate(nfa);
    }

    private final Map<String, Map<String, Set<String>>> rows = new LinkedHashMap<>();
    private final Set<String> alphabet = new LinkedHashSet<>();

    private ThompsonConstruction() {}

    private Fragment fragment() {
        String start = Integer.toString(rows.size());
        String end = Integer.toString(rows.size() + 1);
        rows.put(start, new LinkedHashMap<>());
        rows.put(end, new LinkedHashMap<>());
        return new Fragment(start, end);
    }

    private void edge(String from, String symbol, String... to) {
        rows.get(from).put(symbol, Set.of(to));
    }
}
