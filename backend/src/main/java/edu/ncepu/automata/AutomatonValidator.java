package edu.ncepu.automata;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

import static edu.ncepu.automata.Automaton.EPSILON;

public final class AutomatonValidator {
    private static final int MAX_CELLS = 100_000;

    public Automaton validate(Automaton input) {
        var states = identifiers(input.states(), "states", "状态");
        if (states.isEmpty()) {
            throw new InvalidAutomaton("states", "至少需要一个状态");
        }
        var alphabet = identifiers(input.alphabet(), "alphabet", "输入符号");
        if (alphabet.contains(EPSILON)) {
            throw new InvalidAutomaton("alphabet", "ε 是空转移，请只在转移规则中使用");
        }
        if (!states.contains(input.startState())) {
            throw new InvalidAutomaton("startState", "请选择状态集合中的一个状态作为初态");
        }
        var accepting = targets(input.acceptStates(), states, "acceptStates", "终态");
        if (input.matrix() == null) {
            throw new InvalidAutomaton("matrix", "请提供转换矩阵，无转移时可使用空对象");
        }

        // 先检查输入中的所有键，避免补齐矩阵时静默丢弃未声明的行或列。
        boolean hasEpsilon = false;
        for (var entry : input.matrix().entrySet()) {
            var source = entry.getKey();
            String path = "matrix[" + source + "]";
            if (!states.contains(source)) {
                throw new InvalidAutomaton(path, "起点 “" + source + "” 不在状态集合中");
            }
            if (entry.getValue() == null) {
                throw new InvalidAutomaton(path, "矩阵行不能为空值");
            }
            for (String symbol : entry.getValue().keySet()) {
                if (EPSILON.equals(symbol)) {
                    hasEpsilon = true;
                } else if (!alphabet.contains(symbol)) {
                    throw new InvalidAutomaton(path + "[" + symbol + "]", "符号 “" + symbol + "” 不在字母表中");
                }
            }
        }

        var columns = new ArrayList<>(input.alphabet());
        if (hasEpsilon) {
            columns.add(EPSILON);
        }
        if ((long) states.size() * columns.size() > MAX_CELLS) {
            throw new InvalidAutomaton("matrix", "矩阵超过 " + MAX_CELLS + " 个单元格，请减少状态或符号");
        }
        var matrix = new LinkedHashMap<String, Map<String, Set<String>>>();
        for (String source : input.states()) {
            var rawRow = input.matrix().getOrDefault(source, Map.of());
            var row = new LinkedHashMap<String, Set<String>>();
            for (String symbol : columns) {
                var cell = rawRow.getOrDefault(symbol, Set.of());
                row.put(symbol, cell != null && cell.isEmpty() ? Set.of()
                        : targets(cell, states, "matrix[" + source + "][" + symbol + "]", "目标状态"));
            }
            matrix.put(source, row);
        }
        return new Automaton(input.states(), input.alphabet(), input.startState(), accepting, matrix);
    }

    private Set<String> identifiers(List<String> values, String field, String label) {
        if (values == null) {
            throw new InvalidAutomaton(field, "缺少" + label + "列表");
        }
        var seen = new HashSet<String>();
        for (int i = 0; i < values.size(); i++) {
            String id = values.get(i);
            String path = field + "[" + i + "]";
            if (id == null || id.isBlank() || !id.equals(id.strip())) {
                throw new InvalidAutomaton(path, label + "不能为空或带有首尾空格");
            }
            if (!seen.add(id)) {
                throw new InvalidAutomaton(path, label + " “" + id + "” 重复");
            }
        }
        return seen;
    }

    private Set<String> targets(Set<String> values, Set<String> states, String field, String label) {
        if (values == null) {
            throw new InvalidAutomaton(field, label + "应为数组，空集请使用 []");
        }
        for (String value : values) {
            if (!states.contains(value)) {
                throw new InvalidAutomaton(field, label + " “" + value + "” 不在状态集合中");
            }
        }
        return new TreeSet<>(values);
    }
}
