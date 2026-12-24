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
}
