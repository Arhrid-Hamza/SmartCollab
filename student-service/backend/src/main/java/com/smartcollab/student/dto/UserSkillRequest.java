package com.smartcollab.student.dto;

import java.math.BigDecimal;
import java.util.UUID;

public record UserSkillRequest(
    UUID skillId,
    Integer proficiencyLevel,
    BigDecimal yearsOfExperience
) {}
