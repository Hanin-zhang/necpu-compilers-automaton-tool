package edu.ncepu.automata;

import java.util.List;
import java.util.Map;
import java.util.Set;

/** 行是状态，列是输入符号（含可选的 ε 列），单元格为目标状态集合。 */
public record Automaton(
        List<String> states,
        List<String> alphabet,
        String startState,
        Set<String> acceptStates,
        Map<String, Map<String, Set<String>>> matrix
) {
    public static final String EPSILON = "ε";
}
