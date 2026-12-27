package com.smartcollab.chat.controller;

import com.smartcollab.chat.model.PulsePost;
import com.smartcollab.chat.repository.PulsePostRepository;
import com.smartcollab.chat.security.AuthenticatedUser;
import com.smartcollab.chat.service.PulseMember;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import com.smartcollab.chat.model.PulseFile;
import com.smartcollab.chat.model.PulseProfile;
import com.smartcollab.chat.repository.PulseFileRepository;
import com.smartcollab.chat.repository.PulseProfileRepository;
import org.springframework.http.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/v1/chat/pulse")
@PreAuthorize("hasAnyRole('STUDENT','CAMPUS_ADMIN')")
public class PulseController {
    public record Text(String content) {}
    public record CommentDto(int edits, String authorId, String author, String content, Instant createdAt) {}
    public record PostDto(String category, String title, String status, int edits, Long id, String authorId, String fileName, List<String> likers, String author, String content, Instant createdAt, int likes, boolean liked, List<CommentDto> comments) {}

    private static final Map<String, String> TYPES = Map.of(
            "png", "image/png", "jpg", "image/jpeg", "jpeg", "image/jpeg", "gif", "image/gif", "webp", "image/webp",
            "pdf", "application/pdf", "doc", "application/msword",
            "docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");

    private final PulseFileRepository files;
    private final PulseProfileRepository profiles;
    private final PulsePostRepository posts;
    private final PulseMember members;
    private final SimpMessagingTemplate broker;

    public PulseController(PulseFileRepository files, PulseProfileRepository profiles, PulsePostRepository posts, PulseMember members, SimpMessagingTemplate broker) {
        this.files = files;
        this.profiles = profiles;
        this.posts = posts;
        this.members = members;
        this.broker = broker;
    }

    @GetMapping
    public Map<String, Object> feed(@RequestParam(name = "kind", defaultValue = "POST") String kind, Authentication auth) {
        boolean ideas = "IDEA".equals(kind);
        PulseMember.Me viewer = me(auth);
        String campus = viewer.campus();
        String uid = uid(auth);
        remember(uid, viewer);
        boolean admin = auth.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_CAMPUS_ADMIN"));
        List<PostDto> list = posts.findByCampusOrderByCreatedAtDesc(campus).stream()
                .filter(p -> "DONE".equals(kind) ? p.sourceId != null : p.sourceId == null && (p.status != null) == ideas)
                // idées : les plus aimées d'abord (le tri stable garde la date en cas d'égalité)
                .sorted(Comparator.comparingInt((PulsePost p) -> ideas ? -p.likes.size() : 0))
                .limit(ideas ? Long.MAX_VALUE : 50).map(p -> new PostDto(p.category, p.title, p.status, used(p.edits), 
                p.id, p.authorId, p.fileName, admin ? List.copyOf(p.likes) : List.of(), p.author, p.content, p.createdAt, p.likes.size(), p.likes.contains(uid),
                p.comments.stream().sorted(Comparator.comparing((PulsePost.Comment c) -> c.createdAt))
                        .map(c -> new CommentDto(used(c.edits), c.authorId, c.author, c.content, c.createdAt)).toList())).toList();
        Set<String> ids = new HashSet<>();
        list.forEach(p -> {
            ids.add(p.authorId());
            ids.addAll(p.likers());
            p.comments().forEach(c -> ids.add(c.authorId()));
        });
        ids.remove(null);
        Map<String, PulseProfile> people = new HashMap<>();
        profiles.findAllById(ids).forEach(x -> people.put(x.userId, x));
        // statistiques "You Said, We Did", calculées sur tout le campus
        List<PulsePost> all = posts.findByCampusOrderByCreatedAtDesc(campus);
        Set<String> participants = new HashSet<>();
        Set<String> admins = new HashSet<>();
        Map<Long, String> sources = new HashMap<>();
        List<Long> published = new ArrayList<>();
        for (PulsePost p : all) {
            if (p.status == null) admins.add(p.authorId); else participants.add(p.authorId);
            participants.addAll(p.likes);
            p.comments.forEach(c -> participants.add(c.authorId));
            if (p.sourceId != null) {
                published.add(p.sourceId);
                sources.put(p.id, p.sourceAuthorId);
            }
        }
        participants.removeAll(admins);
        Map<String, Object> stats = Map.of("participants", participants.size(),
                "ideas", all.stream().filter(p -> p.status != null).count(),
                "actions", all.stream().filter(p -> "IMPLEMENTED".equals(p.status)).count());
        return Map.of("me", uid, "campus", campus, "posts", list, "people", people,
                "stats", stats, "published", published, "sources", sources);
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('CAMPUS_ADMIN')")
    @Transactional
    public void publish(@RequestParam(name = "content", defaultValue = "") String content,
                        @RequestParam(name = "file", required = false) MultipartFile file,
                        Authentication auth) throws IOException {
        create(new PulsePost(), content, file, auth);
    }

    @PostMapping(path = "/ideas", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('STUDENT')")
    @Transactional
    public void idea(@RequestParam("title") String title, @RequestParam("content") String content,
                     @RequestParam("category") String category,
                     @RequestParam(name = "file", required = false) MultipartFile file, Authentication auth) throws IOException {
        PulsePost p = new PulsePost();
        p.title = clean(new Text(title), 200);
        p.status = "NEW";
        if (!List.of("PRODUCTIVITY", "ENGINEERING", "UX", "CULTURE", "PROCESS").contains(category))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Catégorie invalide");
        p.category = category;
        create(p, clean(new Text(content), 4000), file, auth);
    }

    @PostMapping(path = "/{id}/done", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('CAMPUS_ADMIN')")
    @Transactional
    public void done(@PathVariable("id") Long id, @RequestParam("title") String title, @RequestParam("content") String content,
                     @RequestParam(name = "file", required = false) MultipartFile file, Authentication auth) throws IOException {
        PulsePost idea = find(id, me(auth));
        if (!"IMPLEMENTED".equals(idea.status)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        if (posts.findByCampusOrderByCreatedAtDesc(idea.campus).stream().anyMatch(p -> id.equals(p.sourceId)))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Déjà publié");
        if (file != null && !String.valueOf(file.getOriginalFilename()).toLowerCase(Locale.ROOT).matches(".*\\.(png|jpe?g|gif|webp)"))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Image uniquement");
        PulsePost p = new PulsePost();
        p.title = clean(new Text(title), 200);
        p.sourceId = id;
        p.sourceAuthorId = idea.authorId;
        create(p, clean(new Text(content), 4000), file, auth);
    }

    private void create(PulsePost p, String content, MultipartFile file, Authentication auth) throws IOException {
        PulseMember.Me me = me(auth);
        remember(uid(auth), me);
        p.campus = me.campus();
        p.author = me.name();
        p.authorId = uid(auth);
        p.content = file == null ? clean(new Text(content), 4000) : content.trim();
        if (p.content.length() > 4000) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        String type = null;
        if (file != null) {
            p.fileName = Objects.requireNonNullElse(file.getOriginalFilename(), "fichier");
            type = TYPES.get(p.fileName.substring(p.fileName.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT));
            if (type == null || (p.status != null && !type.startsWith("image/")) || file.getSize() > 10_000_000 || p.fileName.length() > 200)
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Fichier refusé");
        }
        posts.save(p);
        if (file != null) {
            PulseFile f = new PulseFile();
            f.postId = p.id;
            f.name = p.fileName;
            f.type = type;
            f.data = file.getBytes();
            files.save(f);
        }
        broker.convertAndSend("/topic/pulse/" + p.campus, "changed");
    }

    @GetMapping("/{id}/file")
    public ResponseEntity<byte[]> file(@PathVariable("id") Long id, Authentication auth) {
        find(id, me(auth));
        PulseFile f = files.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(f.type))
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(f.name, StandardCharsets.UTF_8).build().toString())
                .body(f.data);
    }

    @DeleteMapping("/{id}")
    @Transactional
    public void delete(@PathVariable("id") Long id, Authentication auth) {
        PulsePost p = find(id, me(auth));
        mayManage(p, auth);
        files.findById(id).ifPresent(files::delete);
        posts.delete(p); // les J'aime et les commentaires partent avec la publication
        broker.convertAndSend("/topic/pulse/" + p.campus, "changed");
    }

    @PostMapping("/{id}/like")
    public void like(@PathVariable("id") Long id, Authentication auth) {
        PulseMember.Me me = me(auth);
        remember(uid(auth), me);
        PulsePost p = find(id, me);
        if (!p.likes.remove(uid(auth))) p.likes.add(uid(auth));
        save(p);
    }

    @PostMapping("/{id}/comments")
    public void comment(@PathVariable("id") Long id, @RequestBody Text body, Authentication auth) {
        PulseMember.Me me = me(auth);
        PulsePost p = find(id, me);
        PulsePost.Comment c = new PulsePost.Comment();
        c.author = me.name();
        c.authorId = uid(auth);
        remember(c.authorId, me);
        c.content = clean(body, 1000);
        c.createdAt = Instant.now();
        p.comments.add(c);
        save(p);
    }

    public record Edit(String content, Instant createdAt) {}

    public record Change(String title, String content) {}

    @PutMapping("/{id}")
    @Transactional
    public void edit(@PathVariable("id") Long id, @RequestBody Change body, Authentication auth) {
        PulsePost p = find(id, me(auth));
        mayManage(p, auth);
        p.edits = next(p.edits);
        p.content = clean(new Text(body.content()), 4000);
        if (p.status != null || p.sourceId != null) p.title = clean(new Text(body.title()), 200);
        save(p);
    }

    @PutMapping("/{id}/status")
    @PreAuthorize("hasRole('CAMPUS_ADMIN')")
    @Transactional
    public void status(@PathVariable("id") Long id, @RequestBody Text body, Authentication auth) {
        PulsePost p = find(id, me(auth));
        if (p.status == null || body.content() == null
                || !List.of("NEW", "UNDER_REVIEW", "ACCEPTED", "IN_PROGRESS", "IMPLEMENTED", "DECLINED").contains(body.content()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        p.status = body.content();
        save(p);
    }

    /** Publication : l'admin du campus. Idée : uniquement l'étudiant qui l'a proposée. */
    private static void mayManage(PulsePost p, Authentication auth) {
        boolean admin = auth.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_CAMPUS_ADMIN"));
        if (p.status == null ? !admin : !uid(auth).equals(p.authorId))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
    }

    @PutMapping("/{id}/comments")
    @Transactional
    public void editComment(@PathVariable("id") Long id, @RequestBody Edit body, Authentication auth) {
        PulsePost p = find(id, me(auth));
        PulsePost.Comment c = p.comments.stream()
                .filter(x -> uid(auth).equals(x.authorId) && x.createdAt.equals(body.createdAt()))
                .findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        c.edits = next(c.edits);
        c.content = clean(new Text(body.content()), 1000);
        save(p);
    }

    @DeleteMapping("/{id}/comments")
    @Transactional
    public void deleteComment(@PathVariable("id") Long id, @RequestParam("createdAt") Instant createdAt, Authentication auth) {
        PulsePost p = find(id, me(auth));
        if (!p.comments.removeIf(c -> uid(auth).equals(c.authorId) && c.createdAt.equals(createdAt)))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        save(p);
    }

    private static int used(Integer edits) { return edits == null ? 0 : edits; }

    /** Deux modifications au maximum, vérifiées côté serveur. */
    private static int next(Integer edits) {
        if (used(edits) >= 2) throw new ResponseStatusException(HttpStatus.CONFLICT, "Limite de 2 modifications atteinte");
        return used(edits) + 1;
    }

    private void remember(String uid, PulseMember.Me me) {
        PulseProfile x = new PulseProfile();
        x.userId = uid;
        x.name = me.name();
        x.avatarUrl = me.avatarUrl();
        profiles.save(x);
    }

    private void save(PulsePost p) {
        posts.save(p);
        broker.convertAndSend("/topic/pulse/" + p.campus, "changed"); // les clients rechargent le fil
    }

    private PulsePost find(Long id, PulseMember.Me me) {
        return posts.findById(id).filter(p -> p.campus.equals(me.campus()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    private PulseMember.Me me(Authentication auth) { return members.of((String) auth.getCredentials()); }

    private static String uid(Authentication auth) { return ((AuthenticatedUser) auth.getPrincipal()).userId().toString(); }

    private static String clean(Text body, int max) {
        String s = body.content() == null ? "" : body.content().trim();
        if (s.isEmpty() || s.length() > max) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Texte vide ou trop long");
        return s;
    }
}
