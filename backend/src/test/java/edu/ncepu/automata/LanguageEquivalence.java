package edu.ncepu.automata;

import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** 测试专用。统一字母表并确定化后，独立搜索乘积图，返回最短反例。 */
final class LanguageEquivalence {
    private record Pair(String left, String right) {}
    private record Previous(Pair pair, String symbol) {}

    static Optional<List<String>> counterexample(Automaton first, Automaton second) {
        var alphabet = new LinkedHashSet<>(first.alphabet());
        alphabet.addAll(second.alphabet());
        Automaton a = complete(first, List.copyOf(alphabet));
        Automaton b = complete(second, List.copyOf(alphabet));
        var queue = new ArrayDeque<Pair>();
        var previous = new HashMap<Pair, Previous>();
        Pair initial = new Pair(a.startState(), b.startState());
        queue.add(initial);
        previous.put(initial, null);
        while (!queue.isEmpty()) {
            Pair current = queue.remove();
            if (a.acceptStates().contains(current.left()) != b.acceptStates().contains(current.right())) {
                return Optional.of(path(previous, current));
            }
            for (String symbol : alphabet) {
                var next = new Pair(step(a, current.left(), symbol), step(b, current.right(), symbol));
                if (!previous.containsKey(next)) {
                    previous.put(next, new Previous(current, symbol));
                    queue.add(next);
                }
            }
        }
        return Optional.empty();
    }

    private static Automaton complete(Automaton input, List<String> alphabet) {
        var expanded = new Automaton(input.states(), alphabet, input.startState(), input.acceptStates(), input.matrix());
        return new SubsetConstruction().convert(new AutomatonValidator().validate(expanded)).dfa();
    }

    private static String step(Automaton dfa, String state, String symbol) {
        var targets = dfa.matrix().get(state).get(symbol);
        if (targets.size() != 1) throw new AssertionError("需要完整 DFA");
        return targets.iterator().next();
    }

    private static List<String> path(Map<Pair, Previous> previous, Pair end) {
        var symbols = new ArrayDeque<String>();
        for (var link = previous.get(end); link != null; link = previous.get(link.pair())) {
            symbols.addFirst(link.symbol());
        }
        return List.copyOf(symbols);
    }
}
