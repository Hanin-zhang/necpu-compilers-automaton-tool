package edu.ncepu.automata;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** 第 i 帧是读完前 i 个符号后的 ε 闭包。空集也保留一帧，便于逐步回退。 */
public final class AutomatonSimulator {
    public record Result(List<Set<String>> frames, boolean accepted) {}

    public Result simulate(Automaton machine, List<String> symbols) {
        if (symbols == null) throw new InvalidAutomaton("symbols", "请提供输入符号列表，空串请使用 []");
        var alphabet = new HashSet<>(machine.alphabet());
        var frames = new ArrayList<Set<String>>();
        Set<String> current = machine.closure(Set.of(machine.startState()));
        frames.add(current);
        long size = current.size();
        for (int i = 0; i < symbols.size(); i++) {
            String symbol = symbols.get(i);
            if (!alphabet.contains(symbol)) {
                throw new InvalidAutomaton("symbols[" + i + "]",
                        "第 " + (i + 1) + " 个符号 “" + symbol + "” 不在字母表中");
            }
            current = machine.closure(machine.move(current, symbol));
            size += Math.max(1, current.size());
            if (size > AutomatonValidator.MAX_CELLS) {
                throw new InvalidAutomaton("symbols", "模拟步骤过多，请缩短输入串");
            }
            frames.add(current);
        }
        return new Result(frames, !Collections.disjoint(current, machine.acceptStates()));
    }
}
