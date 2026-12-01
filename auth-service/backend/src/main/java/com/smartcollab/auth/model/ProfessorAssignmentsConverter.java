package com.smartcollab.auth.model;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartcollab.auth.dto.ProfessorAssignment;
import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

import java.util.ArrayList;
import java.util.List;

/** Sérialise la liste des niveaux/groupes/matières d'un professeur en JSON dans la colonne `enseignements`. */
@Converter
public class ProfessorAssignmentsConverter implements AttributeConverter<List<ProfessorAssignment>, String> {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final TypeReference<List<ProfessorAssignment>> LIST_TYPE = new TypeReference<>() {};

    @Override
    public String convertToDatabaseColumn(List<ProfessorAssignment> attribute) {
        if (attribute == null || attribute.isEmpty()) {
            return null;
        }
        try {
            return MAPPER.writeValueAsString(attribute);
        } catch (Exception ex) {
            throw new IllegalStateException("Impossible de sérialiser les enseignements", ex);
        }
    }

    @Override
    public List<ProfessorAssignment> convertToEntityAttribute(String dbData) {
        if (dbData == null || dbData.isBlank()) {
            return new ArrayList<>();
        }
        try {
            List<ProfessorAssignment> parsed = MAPPER.readValue(dbData, LIST_TYPE);
            return parsed == null ? new ArrayList<>() : new ArrayList<>(parsed);
        } catch (Exception ex) {
            return new ArrayList<>();
        }
    }
}
