package com.smartcollab.student.dto;

import java.util.List;

/** Mini-tâches saisies par l'étudiant, tâche par tâche (4 maximum par tâche). */
public record MiniTasksRequest(List<Item> tasks) {
    public record Item(String title, List<String> miniTasks) {}
}
