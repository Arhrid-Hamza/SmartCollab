package com.smartcollab.student.dto;

/** task : intitulé de la tâche (à l'ajout seulement) ; title : texte de la mini-tâche. */
public record MiniTaskEditRequest(String task, String title) {}
