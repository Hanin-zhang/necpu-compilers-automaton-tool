package edu.ncepu.automata;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(AutomatonController.class)
class AutomatonControllerTest {
    @Autowired MockMvc mvc;

    private ResultActions validate(String json) throws Exception {
        return mvc.perform(post("/api/automata/validate").contentType(MediaType.APPLICATION_JSON).content(json));
    }

    @Test
    void normalizesSampleAndDeduplicatesTargets() throws Exception {
        validate("""
                {"states":["0","1","2"],"alphabet":["a","b"],"startState":"0","acceptStates":["2"],
                 "matrix":{"0":{"a":["1","1"],"b":["0"]},"1":{"b":["2"]}}}
                """)
                .andExpect(status().isOk())
                .andExpect(content().json("""
                    {"states":["0","1","2"],"alphabet":["a","b"],"startState":"0","acceptStates":["2"],
                     "matrix":{"0":{"a":["1"],"b":["0"]},"1":{"a":[],"b":["2"]},"2":{"a":[],"b":[]}}}
                    """, org.springframework.test.json.JsonCompareMode.STRICT));
    }

    @ParameterizedTest
    @ValueSource(strings = {"[\"9\"]", "null", "\"1\""})
    void rejectsBadCellWithLocation(String cell) throws Exception {
        validate("""
                {"states":["0"],"alphabet":["a"],"startState":"0","acceptStates":[],
                 "matrix":{"0":{"a":%s}}}
                """.formatted(cell))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("matrix[0][a]"))
                .andExpect(jsonPath("$.message").isNotEmpty());
    }

    @ParameterizedTest
    @ValueSource(strings = {"{", "{}", "null", "{\"states\":[],\"states\":[]}"})
    void malformedRequestReturnsStructuredError(String body) throws Exception {
        validate(body).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").isNotEmpty())
                .andExpect(jsonPath("$.message").isNotEmpty());
    }

    @Test
    void determinizeReturnsMatrixSubsetsAndTraceInOneResponse() throws Exception {
        mvc.perform(post("/api/automata/determinize").contentType(MediaType.APPLICATION_JSON).content("""
                {"states":["0","1","2"],"alphabet":["a"],"startState":"0","acceptStates":["2"],
                 "matrix":{"0":{"ε":["1"],"a":["1"]},"1":{"ε":["0"],"a":["2"]}}}
                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dfa.matrix.D0.a[0]").value("D1"))
                .andExpect(jsonPath("$.dfa.matrix.D1.ε").doesNotExist())
                .andExpect(jsonPath("$.dfa.acceptStates[0]").value("D1"))
                .andExpect(jsonPath("$.subsets.D0.length()").value(2))
                .andExpect(jsonPath("$.subsets.D1.length()").value(3))
                .andExpect(jsonPath("$.steps[0].moved[0]").value("1"))
                .andExpect(jsonPath("$.steps[1].discovered").value(false));
    }

    @Test
    void determinizeRejectsUnknownTargetsBeforeConstruction() throws Exception {
        mvc.perform(post("/api/automata/determinize").contentType(MediaType.APPLICATION_JSON).content("""
                {"states":["0"],"alphabet":["a"],"startState":"0","acceptStates":[],
                 "matrix":{"0":{"a":["9"]}}}
                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("matrix[0][a]"));
    }

    @Test
    void minimizeReturnsGroupsMappingAndCompletion() throws Exception {
        mvc.perform(post("/api/automata/minimize").contentType(MediaType.APPLICATION_JSON).content("""
                {"states":["S","U"],"alphabet":["a"],"startState":"S","acceptStates":["S"],"matrix":{}}
                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.alreadyMinimal").value(false))
                .andExpect(jsonPath("$.removed[0]").value("U"))
                .andExpect(jsonPath("$.trap").value("T"))
                .andExpect(jsonPath("$.missingTransitions").value(1))
                .andExpect(jsonPath("$.partitions[0][0][0]").value("S"))
                .andExpect(jsonPath("$.mapping.T").value("M1"))
                .andExpect(jsonPath("$.dfa.matrix.M0.a[0]").value("M1"));
    }

    @Test
    void minimizeExplainsHowToHandleAnNfa() throws Exception {
        mvc.perform(post("/api/automata/minimize").contentType(MediaType.APPLICATION_JSON).content("""
                {"states":["0"],"alphabet":[],"startState":"0","acceptStates":[],
                 "matrix":{"0":{"ε":["0"]}}}
                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("matrix[0][ε]"))
                .andExpect(jsonPath("$.message").value("存在 ε 转移，请先确定化"));
    }

    @Test
    void fromRegexReturnsNormalizedAutomaton() throws Exception {
        mvc.perform(post("/api/automata/from-regex").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"expression":"(a|b)*abb"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.states.length()").value(14))
                .andExpect(jsonPath("$.alphabet.length()").value(2))
                .andExpect(jsonPath("$.matrix['6']['ε'].length()").value(2))
                .andExpect(jsonPath("$.matrix['6'].a").isEmpty())
                .andExpect(jsonPath("$.acceptStates.length()").value(1));
    }

    @Test
    void fromRegexReportsUnmatchedOpeningParenthesis() throws Exception {
        mvc.perform(post("/api/automata/from-regex").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"expression":"(a|b"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("expression[0]"))
                .andExpect(jsonPath("$.message").value("左括号缺少匹配的右括号"));
    }

    @Test
    void fromRegexRequiresAnExpression() throws Exception {
        mvc.perform(post("/api/automata/from-regex").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("expression"));
    }

    @Test
    void toRegexIncludesExpressionAndEliminationOrder() throws Exception {
        mvc.perform(post("/api/automata/to-regex").contentType(MediaType.APPLICATION_JSON).content("""
                {"states":["0","1","2"],"alphabet":["a","b"],"startState":"0","acceptStates":["2"],
                 "matrix":{"0":{"a":["1"],"b":["0"]},"1":{"b":["2"]}}}
                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.expression").value("b*ab"))
                .andExpect(jsonPath("$.eliminationOrder.length()").value(3));
    }

    @Test
    void toRegexValidatesReferences() throws Exception {
        mvc.perform(post("/api/automata/to-regex").contentType(MediaType.APPLICATION_JSON).content("""
                {"states":["0"],"alphabet":["a"],"startState":"0","acceptStates":[],"matrix":{"0":{"a":["9"]}}}
                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("matrix[0][a]"));
    }

    @Test
    void simulationReturnsInitialClosureAndLocatesInvalidInput() throws Exception {
        String body = """
                {"machine":{"states":["0","1"],"alphabet":["id"],"startState":"0","acceptStates":["1"],
                "matrix":{"0":{"id":["1"]}}},"symbols":%s}
                """;
        mvc.perform(post("/api/automata/simulate").contentType(MediaType.APPLICATION_JSON)
                        .content(body.formatted("[\"id\"]")))
                .andExpect(status().isOk())
                .andExpect(content().json("""
                        {"frames":[["0"],["1"]],"accepted":true}
                        """, org.springframework.test.json.JsonCompareMode.STRICT));
        mvc.perform(post("/api/automata/simulate").contentType(MediaType.APPLICATION_JSON)
                        .content(body.formatted("[\"id\",\"ε\"]")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("symbols[1]"));
    }
}
