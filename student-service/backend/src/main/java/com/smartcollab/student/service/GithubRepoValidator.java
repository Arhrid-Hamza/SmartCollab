package com.smartcollab.student.service;

import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Sécurisation du lien GitHub saisi par le leader :
 *  1. format strict : uniquement https://github.com/{owner}/{repo} (rien d'autre : pas d'autre domaine, pas de port,
 *     pas d'identifiants, pas de paramètres, pas de sous-chemin) ;
 *  2. owner et repo suivent les règles de GitHub, donc aucun caractère spécial ne peut arriver dans la requête sortante ;
 *  3. le serveur interroge lui-même l'API publique de GitHub (hôte fixe, pas de SSRF) et n'accepte que les dépôts publics.
 * Le lien enregistré est reconstruit à partir de la réponse de GitHub, jamais copié tel quel depuis la saisie.
 */
@Component
public class GithubRepoValidator {

    private static final Pattern URL = Pattern.compile(
            "^https://(?:www\\.)?github\\.com/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))/([A-Za-z0-9._-]{1,100}?)(?:\\.git)?/?$",
            Pattern.CASE_INSENSITIVE);

    private final RestTemplate http;

    public GithubRepoValidator() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(4000);
        factory.setReadTimeout(6000);
        this.http = new RestTemplate(factory);
    }

    /** Renvoie le lien canonique (https://github.com/owner/repo) ou lève une erreur HTTP avec un message lisible. */
    public String validate(String raw) {
        String input = raw == null ? "" : raw.trim();
        if (input.isEmpty() || input.length() > 200 || input.chars().anyMatch(c -> Character.isWhitespace(c) || Character.isISOControl(c))) {
            throw bad("Entrez un lien GitHub valide, par exemple https://github.com/nom/depot.");
        }
        Matcher m = URL.matcher(input);
        if (!m.matches()) {
            throw bad("Lien refusé : seul un lien de dépôt de la forme https://github.com/nom/depot est accepté.");
        }
        String owner = m.group(1);
        String repo = m.group(2);
        if (repo.equals(".") || repo.equals("..")) {
            throw bad("Nom de dépôt invalide.");
        }

        HttpHeaders headers = new HttpHeaders();
        headers.setAccept(List.of(MediaType.valueOf("application/vnd.github+json")));
        headers.set("User-Agent", "SmartCollab");
        headers.set("X-GitHub-Api-Version", "2022-11-28");
        try {
            Map<?, ?> body = http.exchange("https://api.github.com/repos/{owner}/{repo}", HttpMethod.GET,
                    new HttpEntity<>(headers), Map.class, owner, repo).getBody();
            if (body == null || Boolean.TRUE.equals(body.get("private"))) {
                throw bad("Ce dépôt est privé : rendez-le public pour pouvoir l'utiliser.");
            }
            Object fullName = body.get("full_name");
            if (fullName == null) {
                throw bad("Dépôt introuvable.");
            }
            String canonical = String.valueOf(fullName).toLowerCase(Locale.ROOT).equals((owner + "/" + repo).toLowerCase(Locale.ROOT))
                    ? "https://github.com/" + fullName
                    : "https://github.com/" + owner + "/" + repo; // dépôt renommé / redirigé : on garde ce qui a été saisi
            return canonical;
        } catch (RestClientResponseException e) {
            int status = e.getStatusCode().value();
            if (status == 404) {
                throw bad("Dépôt introuvable ou privé : vérifiez le lien et que le dépôt est public.");
            }
            if (status == 403 || status == 429) {
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                        "GitHub limite temporairement les vérifications. Réessayez dans quelques minutes.");
            }
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "GitHub n'a pas pu vérifier ce dépôt.");
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Impossible de joindre GitHub pour le moment.");
        }
    }

    private static ResponseStatusException bad(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
}
