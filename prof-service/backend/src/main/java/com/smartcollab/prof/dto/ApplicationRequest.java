package com.smartcollab.prof.dto;

import java.util.List;
import java.util.UUID;

public record ApplicationRequest(String teamName, List<UUID> memberIds) {}
