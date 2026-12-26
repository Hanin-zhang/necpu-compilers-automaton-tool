package edu.ncepu.automata;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class AutomatonSimulatorTest {
    private final AutomatonSimulator simulator = new AutomatonSimulator();

    @Test
    void sampleATracesEveryPrefixIncludingEmptySets() {
        var machine = new AutomatonValidator().validate(new Automaton(List.of("0", "1", "2"),
                List.of("a", "b"), "0", Set.of("2"), Map.of(
                "0", Map.of("a", Set.of("1"), "b", Set.of("0")), "1", Map.of("b", Set.of("2")))));
        var result = simulator.simulate(machine, List.of("b", "a", "b"));
        assertEquals(List.of(Set.of("0"), Set.of("0"), Set.of("1"), Set.of("2")), result.frames());
        assertTrue(result.accepted());
        assertFalse(simulator.simulate(machine, List.of("a", "b", "b")).accepted());
        assertEquals(List.of(Set.of("0"), Set.of("1"), Set.of(), Set.of()),
                simulator.simulate(machine, List.of("a", "a", "b")).frames());
        assertFalse(simulator.simulate(machine, List.of()).accepted());
    }

    @Test
    void emptyInputFollowsEpsilonCyclesAndBranches() {
        var machine = ThompsonConstruction.convert("(ε|a)*");
        var result = simulator.simulate(machine, List.of());
        assertEquals(1, result.frames().size());
        assertTrue(result.accepted());
        assertTrue(simulator.simulate(machine, List.of("a", "a")).accepted());
        assertThrows(InvalidAutomaton.class, () -> simulator.simulate(machine, null));
    }

    @Test
    void sampleCMatchesIndependentSearchForAllWordsThroughLengthSix() {
        var machine = ThompsonConstruction.convert("(a|b)*abb");
        for (int i = 1; i < 128; i++) {
            String word = Integer.toBinaryString(i).substring(1).replace('0', 'a').replace('1', 'b');
            var result = simulator.simulate(machine, word.codePoints().mapToObj(Character::toString).toList());
            assertEquals(word.length() + 1, result.frames().size());
            assertEquals(AutomatonAcceptance.accepts(machine, word), result.accepted(), word);
            assertEquals(word.endsWith("abb"), result.accepted(), word);
        }
    }
}
