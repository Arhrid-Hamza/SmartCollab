package com.smartcollab.student.dto;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

/** Avancement du groupe (en %) et ce que chaque membre a commencé ou terminé. La somme des parts des membres = percent. */
public record ProjectActivityDto(int percent, List<Member> members, List<Event> events) {
    public record Member(UUID userId, int percent) {}

    /** title : la mini-tâche, ou la tâche si elle n'en a pas. status : EN_COURS ou FINI. */
    public record Event(UUID userId, String title, String task, String status, OffsetDateTime at) {}
}
