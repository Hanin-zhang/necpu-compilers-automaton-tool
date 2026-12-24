package edu.ncepu.automata;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.Set;

import static edu.ncepu.automata.AutomatonAcceptance.accepts;
import static org.junit.jupiter.api.Assertions.*;

class SubsetConstructionTest {
    private static final List<String> ABC = List.of("0", "1", "2");
    private static final List<String> ALPHABET = List.of("a", "b");
    private static final Automaton SAMPLE_A = new Automaton(ABC, ALPHABET, "0", Set.of("2"),
            Map.of("0", Map.of("a", Set.of("1"), "b", Set.of("0")),
                   "1", Map.of("b", Set.of("2"))));

    private SubsetConstruction.Result convert(Automaton input) {
        var validator = new AutomatonValidator();
        var result = new SubsetConstruction().convert(validator.validate(input));
        var dfa = result.dfa();
        assertEquals(dfa, validator.validate(dfa));
        assertEquals(input.alphabet(), dfa.alphabet());
        assertEquals(dfa.states().size() * dfa.alphabet().size(), result.steps().size());
        for (var row : dfa.matrix().values()) {
            assertEquals(Set.copyOf(dfa.alphabet()), row.keySet());
            row.values().forEach(cell -> assertEquals(1, cell.size()));
        }
        return result;
    }

    @Test
    void sampleAMatchesEveryHandCalculatedCellIncludingTheTrap() {
        var result = convert(SAMPLE_A);
        assertEquals(Map.of("D0", Set.of("0"), "D1", Set.of("1"),
                            "D2", Set.of(), "D3", Set.of("2")), result.subsets());
        assertEquals("D0", result.dfa().startState());
        assertEquals(Set.of("D3"), result.dfa().acceptStates());
        assertEquals(Map.of(
                "D0", Map.of("a", Set.of("D1"), "b", Set.of("D0")),
                "D1", Map.of("a", Set.of("D2"), "b", Set.of("D3")),
                "D2", Map.of("a", Set.of("D2"), "b", Set.of("D2")),
                "D3", Map.of("a", Set.of("D2"), "b", Set.of("D2"))), result.dfa().matrix());
        for (String word : List.of("ab", "bab", "bbab")) assertTrue(accepts(result.dfa(), word));
        for (String word : List.of("", "a", "abb")) assertFalse(accepts(result.dfa(), word));
    }

    @Test
    void epsilonCycleTerminatesAndBothBranchesContributeToTheNextClosure() {
        var input = new Automaton(ABC, List.of("a"), "0", Set.of("2"), Map.of(
                "0", Map.of("ε", Set.of("1"), "a", Set.of("1")),
                "1", Map.of("ε", Set.of("0"), "a", Set.of("2"))));
        var result = convert(input);
        assertEquals(Map.of("D0", Set.of("0", "1"), "D1", Set.of("0", "1", "2")), result.subsets());
        assertEquals(Set.of("D1"), result.dfa().acceptStates());
        assertEquals(List.of(
                new SubsetConstruction.Step("D0", "a", Set.of("1", "2"), "D1", true),
                new SubsetConstruction.Step("D1", "a", Set.of("1", "2"), "D1", false)), result.steps());
        assertFalse(accepts(input, ""));
        assertTrue(accepts(input, "a"));
        assertTrue(accepts(result.dfa(), "aa"));
    }

    @Test
    void emptyAlphabetAndAcceptingInitialClosureNeedNoTrapOrSteps() {
        var input = new Automaton(ABC, List.of(), "0", Set.of("1"), Map.of("0", Map.of("ε", Set.of("1"))));
        var result = convert(input);
        assertEquals(Map.of("D0", Set.of("0", "1")), result.subsets());
        assertTrue(accepts(result.dfa(), ""));
        assertFalse(accepts(result.dfa(), "a"));
        assertTrue(result.steps().isEmpty());
    }

    @Test
    void completeInputIgnoresUnreachableStatesAndDoesNotInventAnEmptySet() {
        var m = new Automaton(ABC, List.of("id"), "0", Set.of(), Map.of("0", Map.of("id", Set.of("0"))));
        var result = convert(m);
        assertEquals(Map.of("D0", Set.of("0")), result.subsets());
        assertTrue(result.dfa().acceptStates().isEmpty());
        assertFalse(accepts(result.dfa(), List.of("id")));
    }

    @Test
    void compareIndependentRunsForEveryBinaryWordUpToLengthSix() {
        var branching = new Automaton(ABC, ALPHABET, "0", Set.of("2"), Map.of(
                "0", Map.of("a", Set.of("0", "1"), "b", Set.of("0")),
                "1", Map.of("ε", Set.of("2")), "2", Map.of("ε", Set.of("1"))));
        for (var nfa : List.of(SAMPLE_A, branching)) {
            var dfa = convert(nfa).dfa();
            for (int n = 1; n < 128; n++) {
                String word = Integer.toBinaryString(n).substring(1).replace('0', 'a').replace('1', 'b');
                boolean expected = nfa == SAMPLE_A ? word.matches("b*ab") : word.endsWith("a");
                assertEquals(expected, accepts(nfa, word), word);
                assertEquals(expected, accepts(dfa, word), word);
            }
        }
    }
}
