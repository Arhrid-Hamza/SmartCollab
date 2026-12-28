package com.smartcollab.prof.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.smartcollab.prof.service.GeminiAiService;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/projects/ai")
@PreAuthorize("hasRole('PROFESSOR')")
public class ProfAiController {
    private final GeminiAiService gemini;

    public ProfAiController(GeminiAiService gemini) {
        this.gemini = gemini;
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        return Map.of("configured", gemini.isConfigured());
    }

    @PostMapping("/generate-note")
    public ResponseEntity<Map<String, Object>> generateNote(@RequestBody Map<String, Object> body) {
        String noteType = String.valueOf(body.getOrDefault("noteType", "COURSE_NOTE"));
        String topic = String.valueOf(body.getOrDefault("topic", ""));
        String projectTitle = String.valueOf(body.getOrDefault("projectTitle", ""));
        String deadline = String.valueOf(body.getOrDefault("deadline", ""));
        String statsSummary = String.valueOf(body.getOrDefault("statsSummary", ""));

        String prompt = """
                Tu es l'assistant pédagogique IA d'un professeur universitaire (EMSI).
                Rédige une note claire, professionnelle et structurée en français à destination de ses étudiants.
                Type de note : %s
                Sujet / consigne : %s
                Projet concerné : %s
                Échéance : %s
                Contexte statistiques : %s

                Réponds UNIQUEMENT avec un objet JSON valide sans markdown contenant exactement :
                {"title": "Titre concis de la note", "content": "Contenu complet et bien structuré de la note"}
                """.formatted(noteType, topic, projectTitle, deadline, statsSummary);

        JsonNode json = gemini.generateJson(prompt);
        return ResponseEntity.ok(Map.of(
                "title", json.path("title").asText("Note pédagogique"),
                "content", json.path("content").asText("")
        ));
    }

    @PostMapping("/reply-student")
    public ResponseEntity<Map<String, Object>> replyStudent(@RequestBody Map<String, Object> body) {
        String question = String.valueOf(body.getOrDefault("question", ""));
        String studentName = String.valueOf(body.getOrDefault("studentName", "Étudiant"));
        String projectTitle = String.valueOf(body.getOrDefault("projectTitle", "Projet"));
        String deadline = String.valueOf(body.getOrDefault("deadline", ""));
        String teamProgress = String.valueOf(body.getOrDefault("teamProgress", ""));

        String prompt = """
                Tu es l'assistant IA d'un professeur universitaire (EMSI) qui répond au message d'un étudiant.
                Rédige une réponse polie, concise, utile et bienveillante en français (3 à 5 phrases max), directement prête à être envoyée.
                Étudiant : %s
                Projet : %s
                Échéance : %s
                Avancement équipe : %s
                Message / question de l'étudiant : %s

                Réponds UNIQUEMENT avec le texte de la réponse (pas de JSON, pas de guillemets autour).
                """.formatted(studentName, projectTitle, deadline, teamProgress, question);

        String reply = gemini.generateText(prompt);
        return ResponseEntity.ok(Map.of("reply", reply));
    }

    @PostMapping("/insights")
    public ResponseEntity<Map<String, Object>> insights(@RequestBody Map<String, Object> body) {
        String statsSummary = String.valueOf(body.getOrDefault("statsSummary", ""));

        String prompt = """
                Tu es l'assistant analytique IA d'un professeur universitaire.
                Voici les statistiques actuelles de ses projets et étudiants :
                %s

                Donne un diagnostic bref et 3 à 4 recommandations concrètes et actionnables en français.
                Réponds UNIQUEMENT avec un objet JSON valide sans markdown :
                {"summary": "Synthèse en 1-2 phrases", "recommendations": ["Rec 1", "Rec 2", "Rec 3"]}
                """.formatted(statsSummary);

        JsonNode json = gemini.generateJson(prompt);
        List<String> recs = new ArrayList<>();
        json.path("recommendations").forEach(n -> {
            if (!n.asText().isBlank()) recs.add(n.asText());
        });
        return ResponseEntity.ok(Map.of(
                "summary", json.path("summary").asText(""),
                "recommendations", recs
        ));
    }
}
