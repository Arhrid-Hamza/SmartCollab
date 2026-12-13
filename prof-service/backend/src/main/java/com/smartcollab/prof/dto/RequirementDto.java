package com.smartcollab.prof.dto;

import java.math.BigDecimal;
import java.util.UUID;

public record RequirementDto(UUID skillId, int minimumLevel, BigDecimal weight, boolean mandatory) {}
