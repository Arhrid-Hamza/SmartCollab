package com.smartcollab.student.controller;

import com.smartcollab.student.dto.SkillDto;
import com.smartcollab.student.model.Skill;
import com.smartcollab.student.repository.SkillRepository;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Catalogue des compétences (GET : tout utilisateur connecté ; POST : ADMIN). */
@RestController
@RequestMapping("/api/v1/skills")
public class SkillController {

    private final SkillRepository skillRepository;

    public SkillController(SkillRepository skillRepository) {
        this.skillRepository = skillRepository;
    }

    @GetMapping
    public ResponseEntity<List<SkillDto>> getAllSkills() {
        List<SkillDto> skills = skillRepository.findAll().stream()
                .map(s -> new SkillDto(s.getId(), s.getName(), s.getCategory(), s.getDescription()))
                .toList();
        return ResponseEntity.ok(skills);
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<SkillDto> createSkill(@RequestBody SkillDto dto) {
        Skill saved = skillRepository.save(new Skill(dto.name(), dto.category(), dto.description()));
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new SkillDto(saved.getId(), saved.getName(), saved.getCategory(), saved.getDescription()));
    }
}
