package com.smartcollab.student.dto;

import java.util.List;
import java.util.UUID;

public record TeamProgressDto(UUID userId, String firstName, String lastName, String title,
                              List<Mini> miniTasks) {
    public record Mini(Long id, String title, String status) {}
}
