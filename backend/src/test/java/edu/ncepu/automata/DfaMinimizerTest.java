package edu.ncepu.automata;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.List;
import java.util.Map;
import java.util.Set;

import static edu.ncepu.automata.AutomatonAcceptance.accepts;
import static org.junit.jupiter.api.Assertions.*;

class DfaMinimizerTest {
    private static final List<String> AB = List.of("a", "b");
    private static final Automaton B = new Automaton(List.of("A", "B", "C", "D"), AB, "A", Set.of("D"),
            Map.of("A", row("B", "C"), "B", row("D", "A"), "C", row("D", "A"), "D", row("D", "D")));

    private static Map<String, Set<String>> row(String a, String b) {
        return Map.of("a", Set.of(a), "b", Set.of(b));
    }

    private DfaMinimizer.Result minimize(Automaton input) {
        var validator = new AutomatonValidator();
        var result = new DfaMinimizer().minimize(validator.validate(input));
        assertEquals(result.dfa(), validator.validate(result.dfa()));
        for (var row : result.dfa().matrix().values()) {
            assertEquals(Set.copyOf(input.alphabet()), row.keySet());
            row.values().forEach(targets -> assertEquals(1, targets.size()));
        }
        return result;
    }

    @Test
    void sampleBPartitionsAndQuotientMatchByHand() {
        var result = minimize(B);
        assertFalse(result.alreadyMinimal());
        assertEquals(List.of(List.of(List.of("A", "B", "C"), List.of("D")),
                             List.of(List.of("A"), List.of("B", "C"), List.of("D"))), result.partitions());
        assertEquals(Map.of("A", "M0", "B", "M1", "C", "M1", "D", "M2"), result.mapping());
        assertEquals("M0", result.dfa().startState());
        assertEquals(Set.of("M2"), result.dfa().acceptStates());
        assertEquals(Map.of("M0", row("M1", "M1"), "M1", row("M2", "M0"), "M2", row("M2", "M2")),
                result.dfa().matrix());
        var next = minimize(result.dfa());
        assertTrue(next.alreadyMinimal());
        assertEquals(result.dfa(), next.dfa());
    }

    @Test
    void compareAll127WordsBeforeAfterAndAfterRepeating() {
        var minimal = minimize(B).dfa();
        var repeated = minimize(minimal).dfa();
        for (int n = 1; n < 128; n++) {
            String word = Integer.toBinaryString(n).substring(1).replace('0', 'a').replace('1', 'b');
            assertEquals(accepts(B, word), accepts(minimal, word), word);
            assertEquals(accepts(B, word), accepts(repeated, word), word);
        }
    }

    @Test
    void removeUnreachableBeforeFillingMissingCells() {
        var rows = new java.util.HashMap<>(B.matrix());
        rows.put("X", row("X", "X"));
        var result = minimize(new Automaton(List.of("A","B","C","D","X","Y"), AB, "A", B.acceptStates(), rows));
        assertEquals(List.of("X", "Y"), result.removed());
        assertNull(result.trap());
        assertEquals(0, result.missingTransitions());
        assertEquals(minimize(B).dfa(), result.dfa());
        assertFalse(result.mapping().containsKey("X"));
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void uniformAcceptanceHasOneClass(boolean allFinal) {
        var result = minimize(new Automaton(B.states(), AB, "A", allFinal ? Set.copyOf(B.states()) : Set.of(), B.matrix()));
        assertEquals(1, result.partitions().size());
        assertEquals(Map.of("M0", row("M0", "M0")), result.dfa().matrix());
        assertEquals(allFinal, accepts(result.dfa(), ""));
    }

    @Test
    void sampleANeedsTwoSplitsAndAReachableTrap() {
        var a = new Automaton(List.of("0", "1", "2"), AB, "0", Set.of("2"),
                Map.of("0", row("1", "0"), "1", Map.of("b", Set.of("2"))));
        var result = minimize(a);
        assertFalse(result.alreadyMinimal());
        assertEquals(3, result.missingTransitions());
        assertEquals(3, result.partitions().size());
        assertEquals(4, result.dfa().states().size());
        String trap = result.mapping().get(result.trap());
        assertEquals(row(trap, trap), result.dfa().matrix().get(trap));
        var complete = new SubsetConstruction().convert(new AutomatonValidator().validate(a)).dfa();
        assertTrue(minimize(complete).alreadyMinimal());
        assertTrue(accepts(result.dfa(), "bab"));
        assertFalse(accepts(result.dfa(), "baa"));
    }

    @Test
    void trapCanMergeWithAnExistingDeadStateWithoutNameCollision() {
        var result = minimize(new Automaton(List.of("S", "T"), AB, "S", Set.of("S"),
                Map.of("S", Map.of("a", Set.of("T")), "T", row("T", "T"))));
        assertEquals("T1", result.trap());
        assertEquals(result.mapping().get("T"), result.mapping().get("T1"));
        assertEquals(2, result.dfa().states().size());
        assertFalse(result.alreadyMinimal());
    }

    @Test
    void emptyAlphabetAndEmptyEpsilonColumnAreDeterministic() {
        var result = minimize(new Automaton(List.of("S"), List.of(), "S", Set.of("S"),
                Map.of("S", Map.of("ε", Set.of()))));
        assertTrue(result.alreadyMinimal());
        assertTrue(accepts(result.dfa(), ""));
    }

    @Test
    void rejectEpsilonAndMultipleTargetsEvenWhenUnreachable() {
        for (var edge : List.of(Map.of("ε", Set.of("X")), Map.of("a", Set.of("X", "S")))) {
            var error = assertThrows(InvalidAutomaton.class, () -> minimize(
                    new Automaton(List.of("S", "X"), AB, "S", Set.of(), Map.of("X", edge))));
            assertTrue(error.getMessage().contains("请先确定化"));
            assertEquals("matrix[X][" + edge.keySet().iterator().next() + "]", error.field());
        }
    }
}
