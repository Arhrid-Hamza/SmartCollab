package com.smartcollab.student.dto;

import java.util.UUID;

public record SkillDto(
    UUID id,
    String name,
    String category,
    String description
) {}
