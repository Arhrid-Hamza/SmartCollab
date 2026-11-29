package com.smartcollab.student.config;

import com.smartcollab.student.model.Skill;
import com.smartcollab.student.repository.SkillRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Configuration;

import java.util.List;

@Configuration
public class DataInitializer implements CommandLineRunner {

    private final SkillRepository skillRepository;

    public DataInitializer(SkillRepository skillRepository) {
        this.skillRepository = skillRepository;
    }

    @Override
    public void run(String... args) {
        // Seed default skills if empty
        if (skillRepository.count() == 0) {
            skillRepository.saveAll(List.of(
                    new Skill("Java / Spring Boot", "BACKEND", "Développement backend robuste avec Spring Boot et Spring Cloud"),
                    new Skill("React.js", "FRONTEND", "Applications Web monopages interactives avec React et Hooks"),
                    new Skill("Docker & Kubernetes", "DEVOPS", "Conteneurisation et orchestration de microservices"),
                    new Skill("MySQL", "BACKEND", "Bases de données relationnelles MySQL et requêtage optimisé"),
                    new Skill("Python / Machine Learning", "DATA_AI", "Modélisation de données, algorithmes prédictifs et IA"),
                    new Skill("Tailwind CSS", "FRONTEND", "Framework CSS utility-first moderne et réactif"),
                    new Skill("Apache Kafka", "DEVOPS", "Architecture événementielle et messagerie distribuée temps réel"),
                    new Skill("Flutter / Dart", "MOBILE", "Développement d'applications mobiles cross-platform iOS & Android")
            ));
            System.out.println("[student-service] Seeded default skills");
        }
    }
}
