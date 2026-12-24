package edu.ncepu.automata;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** 对通过基础校验的矩阵先清理、补全，再用 Moore 划分细化法构造商自动机。 */
public final class DfaMinimizer {
    public record Result(Automaton dfa, boolean alreadyMinimal, List<String> removed,
                         String trap, int missingTransitions, List<List<List<String>>> partitions,
                         Map<String, String> mapping) {}

    public Result minimize(Automaton input) {
        checkDeterministic(input);
        // 从初态按字母表顺序访问。只补可达部分的缺失转移，避免产生不可达的陷阱。
        var rows = new LinkedHashMap<String, Map<String, String>>();
        var queue = new ArrayDeque<String>();
        queue.add(input.startState());
        String trap = null;
        int missing = 0;
        while (!queue.isEmpty()) {
            String state = queue.remove();
            if (rows.containsKey(state)) continue;
            var row = new LinkedHashMap<String, String>();
            for (String symbol : input.alphabet()) {
                var targets = input.matrix().get(state).get(symbol);
                if (targets.isEmpty()) {
                    if (trap == null) trap = trapName(input);
                    row.put(symbol, trap);
                    missing++;
                } else {
                    String target = targets.iterator().next();
                    row.put(symbol, target);
                    queue.add(target);
                }
            }
            rows.put(state, row);
        }
        var removed = input.states().stream().filter(s -> !rows.containsKey(s)).toList();
        if (trap != null) {
            var loops = new LinkedHashMap<String, String>();
            for (String symbol : input.alphabet()) loops.put(symbol, trap);
            rows.put(trap, loops);
        }

        var partitions = refine(rows, input.acceptStates());
        var groups = partitions.getLast();
        boolean minimal = removed.isEmpty() && trap == null && groups.size() == rows.size();
        if ((long) groups.size() * input.alphabet().size() > AutomatonValidator.MAX_CELLS) {
            throw new InvalidAutomaton("matrix", "最小化结果超过 " + AutomatonValidator.MAX_CELLS + " 个单元格");
        }
        var mapping = new LinkedHashMap<String, String>();
        for (int i = 0; i < groups.size(); i++) {
            String id = minimal ? groups.get(i).getFirst() : "M" + i;
            for (String member : groups.get(i)) mapping.put(member, id);
        }

        var matrix = new LinkedHashMap<String, Map<String, Set<String>>>();
        var accepting = new LinkedHashSet<String>();
        for (var group : groups) {
            // 稳定划分中，同组状态经同一符号到达同一组，任选代表即可。
            String representative = group.getFirst();
            String id = mapping.get(representative);
            if (input.acceptStates().contains(representative)) accepting.add(id);
            var row = new LinkedHashMap<String, Set<String>>();
            rows.get(representative).forEach((symbol, target) -> row.put(symbol, Set.of(mapping.get(target))));
            matrix.put(id, row);
        }
        var dfa = new Automaton(List.copyOf(matrix.keySet()), input.alphabet(),
                mapping.get(input.startState()), accepting, matrix);
        return new Result(dfa, minimal, removed, trap, missing, partitions, mapping);
    }

    private void checkDeterministic(Automaton input) {
        for (var row : input.matrix().entrySet()) {
            for (var cell : row.getValue().entrySet()) {
                boolean epsilon = cell.getKey().equals(Automaton.EPSILON);
                if (cell.getValue().size() > (epsilon ? 0 : 1)) {
                    throw new InvalidAutomaton("matrix[" + row.getKey() + "][" + cell.getKey() + "]",
                            (epsilon ? "存在 ε 转移" : "同一符号有多个目标") + "，请先确定化");
                }
            }
        }
    }

    private String trapName(Automaton input) {
        String name = "T";
        for (int i = 1; input.matrix().containsKey(name); i++) name = "T" + i;
        return name;
    }

    private List<List<List<String>>> refine(Map<String, Map<String, String>> rows, Set<String> accepting) {
        var initial = new LinkedHashMap<Boolean, List<String>>();
        for (String state : rows.keySet()) {
            initial.computeIfAbsent(accepting.contains(state), k -> new ArrayList<>()).add(state);
        }
        var history = new ArrayList<List<List<String>>>();
        history.add(List.copyOf(initial.values()));
        while (true) {
            var current = history.getLast();
            var index = new HashMap<String, Integer>();
            for (int i = 0; i < current.size(); i++) {
                for (String state : current.get(i)) index.put(state, i);
            }
            var next = new ArrayList<List<String>>();
            for (var group : current) {
                if (group.size() == 1) {
                    next.add(group);
                    continue;
                }
                // 每行都是同一字母表顺序。签名只使用上一轮的组号，整轮结束后再更新。
                var split = new LinkedHashMap<List<Integer>, List<String>>();
                for (String state : group) {
                    var signature = rows.get(state).values().stream().map(index::get).toList();
                    split.computeIfAbsent(signature, k -> new ArrayList<>()).add(state);
                }
                next.addAll(split.values());
            }
            if (next.size() == current.size()) return history;
            history.add(next);
        }
    }
}
