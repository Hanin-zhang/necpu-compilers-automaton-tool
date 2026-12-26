package edu.ncepu.automata;

import java.util.ArrayDeque;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

/** 行是状态，列是输入符号（含可选的 ε 列），单元格为目标状态集合。 */
public record Automaton(
        List<String> states,
        List<String> alphabet,
        String startState,
        Set<String> acceptStates,
        Map<String, Map<String, Set<String>>> matrix
) {
    public static final String EPSILON = "ε";

    Set<String> move(Set<String> states, String symbol) {
        var targets = new TreeSet<String>();
        for (String state : states) {
            targets.addAll(matrix.get(state).get(symbol));
        }
        return targets;
    }

    Set<String> closure(Set<String> seeds) {
        var reached = new TreeSet<>(seeds);
        var queue = new ArrayDeque<>(seeds);
        while (!queue.isEmpty()) {
            var row = matrix.get(queue.remove());
            for (String next : row.getOrDefault(EPSILON, Set.of())) {
                if (reached.add(next)) queue.add(next);
            }
        }
        return Collections.unmodifiableSet(reached);
    }
}
