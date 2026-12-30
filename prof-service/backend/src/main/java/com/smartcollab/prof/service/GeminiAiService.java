package com.smartcollab.prof.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class GeminiAiService {
    private static final String BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent";

    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;
    private final String apiKey;
    private final String model;

    public GeminiAiService(
            ObjectMapper objectMapper,
            @Value("${gemini.api-key:}") String apiKey,
            @Value("${gemini.model:gemini-3.5-flash-lite}") String model) {
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.model = (model == null || model.isBlank()) ? "gemini-3.5-flash-lite" : model.trim();
    }

    public boolean isConfigured() {
        return !apiKey.isBlank();
    }

    public String generateText(String prompt) {
        return callGemini(prompt, false);
    }

    public JsonNode generateJson(String prompt) {
        String raw = callGemini(prompt, true);
        String cleaned = raw
                .replaceAll("^```json\\s*", "")
                .replaceAll("^```\\s*", "")
                .replaceAll("\\s*```$", "")
                .trim();
        try {
            return objectMapper.readTree(cleaned);
        } catch (Exception e) {
            throw new IllegalStateException("Format JSON invalide retourné par Gemini.", e);
        }
    }

    /** Discussion à plusieurs tours : contents au format Gemini (role user / model). */
    public String chat(String instructions, List<Map<String, Object>> contents) {
        return send(Map.of(
                "systemInstruction", Map.of("parts", List.of(Map.of("text", instructions))),
                "contents", contents), Duration.ofSeconds(60));
    }

    private String callGemini(String prompt, boolean jsonMode) {
        Map<String, Object> body = jsonMode
                    ? Map.of(
                            "contents", List.of(Map.of("parts", List.of(Map.of("text", prompt)))),
                            "generationConfig", Map.of("responseMimeType", "application/json")
                    )
                    : Map.of(
                            "contents", List.of(Map.of("parts", List.of(Map.of("text", prompt))))
                    );
        return send(body, Duration.ofSeconds(25));
    }

    private String send(Map<String, Object> body, Duration timeout) {
        if (!isConfigured()) {
            throw new IllegalStateException("Clé API Gemini non configurée.");
        }
        try {
            String jsonBody = objectMapper.writeValueAsString(body);
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(String.format(BASE_URL, model)))
                    .timeout(timeout)
                    .header("Content-Type", "application/json")
                    .header("x-goog-api-key", apiKey)
                    .POST(HttpRequest.BodyPublishers.ofString(jsonBody))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw new IllegalStateException("Erreur Gemini HTTP " + response.statusCode());
            }

            JsonNode root = objectMapper.readTree(response.body());
            JsonNode textNode = root.path("candidates").path(0).path("content").path("parts").path(0).path("text");
            if (textNode.isMissingNode() || textNode.asText().isBlank()) {
                throw new IllegalStateException("Réponse Gemini vide.");
            }
            return textNode.asText().trim();
        } catch (Exception e) {
            throw new IllegalStateException("Appel Gemini impossible : " + e.getMessage(), e);
        }
    }
}
