package com.smartcollab.student.dto;

import java.util.List;
import java.util.UUID;

/** Les tâches d'un étudiant dans son groupe. */
public record TeamTaskDto(UUID userId, String firstName, String lastName, List<String> tasks) {}
