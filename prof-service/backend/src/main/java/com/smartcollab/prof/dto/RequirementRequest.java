package com.smartcollab.prof.dto;

import java.math.BigDecimal;
import java.util.UUID;

public record RequirementRequest(UUID skillId, Integer minimumLevel, BigDecimal weight, Boolean mandatory) {}
