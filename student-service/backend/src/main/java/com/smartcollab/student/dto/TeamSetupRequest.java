package com.smartcollab.student.dto;

import java.util.List;
import java.util.UUID;

/** Configuration finale du groupe par le leader : lien GitHub + tâches réparties entre les membres. */
public record TeamSetupRequest(String githubUrl, List<Assignment> assignments) {
    public record Assignment(UUID userId, List<String> tasks) {}
}
