package edu.ncepu.automata;

import java.util.ArrayDeque;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** 测试用判定器。直接搜索 (状态, 已读符号数)，不调用确定化或其闭包实现。 */
final class AutomatonAcceptance {
    private record Cursor(String state, int offset) {}

    static boolean accepts(Automaton machine, String word) {
        return accepts(machine, word.codePoints().mapToObj(Character::toString).toList());
    }

    static boolean accepts(Automaton machine, List<String> symbols) {
        if (!machine.alphabet().containsAll(symbols)) return false;
        var pending = new ArrayDeque<Cursor>();
        var visited = new HashSet<Cursor>();
        pending.push(new Cursor(machine.startState(), 0));
        while (!pending.isEmpty()) {
            var cursor = pending.pop();
            if (!visited.add(cursor)) continue;
            int i = cursor.offset();
            if (i == symbols.size() && machine.acceptStates().contains(cursor.state())) return true;
            var row = machine.matrix().getOrDefault(cursor.state(), Map.of());
            for (String next : row.getOrDefault(Automaton.EPSILON, Set.of())) {
                pending.push(new Cursor(next, i));
            }
            if (i < symbols.size()) {
                for (String next : row.getOrDefault(symbols.get(i), Set.of())) {
                    pending.push(new Cursor(next, i + 1));
                }
            }
        }
        return false;
    }
}
