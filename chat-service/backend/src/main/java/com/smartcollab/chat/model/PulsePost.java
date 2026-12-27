package com.smartcollab.chat.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.*;

@Entity
@Table(name = "pulse_posts")
public class PulsePost {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
    public String campus;
    public String author;
    public String authorId;
    public String fileName;
    public Integer edits;
    public String title; // idées seulement
    public String category;
    public Long sourceId; // "You Said, We Did" : idée d'origine
    public String sourceAuthorId;
    public String status; // null = publication, sinon état de l'idée
    @Column(length = 4000) public String content;
    public Instant createdAt = Instant.now();
    @ElementCollection(fetch = FetchType.EAGER) public Set<String> likes = new HashSet<>();
    @ElementCollection(fetch = FetchType.EAGER) public Set<Comment> comments = new HashSet<>();

    @Embeddable
    public static class Comment {
        public String author;
        public String authorId;
        public Integer edits;
        @Column(length = 1000) public String content;
        public Instant createdAt;

        // Sans equals/hashCode, la jointure likes x commentaires duplique chaque commentaire.
        @Override public boolean equals(Object o) {
            return o instanceof Comment c && Objects.equals(authorId, c.authorId) && Objects.equals(createdAt, c.createdAt);
        }
        @Override public int hashCode() { return Objects.hash(authorId, createdAt); }
    }
}
