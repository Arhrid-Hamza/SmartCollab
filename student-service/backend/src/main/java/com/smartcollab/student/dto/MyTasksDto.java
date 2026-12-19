package com.smartcollab.student.dto;

import java.util.List;

/** Mes tâches et leurs mini-tâches. done = true quand j'ai déjà rempli (et enregistré) mes mini-tâches. */
public record MyTasksDto(boolean done, List<Item> tasks) {
    public record Item(String title, List<Mini> miniTasks) {}

    /** status : PAS_ENCORE, EN_COURS ou FINI. */
    public record Mini(Long id, String title, String status) {}
}
