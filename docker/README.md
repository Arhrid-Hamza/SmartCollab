# Base de données : Docker ou XAMPP

Choisissez **un seul** des deux (ils utilisent le même port, 3306). Dans les deux cas : `localhost:3306`, utilisateur `root`, sans mot de passe. Aucun fichier de configuration à modifier.

Les données de Docker et de XAMPP sont séparées : elles ne se synchronisent pas.

## Docker

1. Ouvrez Docker Desktop, et arrêtez MySQL dans XAMPP.
2. Depuis la racine du projet (le fichier `backup.sql` doit y être) :

```bash
docker compose -f docker/docker-compose.yml up -d
```

3. phpMyAdmin : http://localhost:8085

Au premier démarrage, les bases sont créées et `backup.sql` est importé. Aux démarrages suivants, vos données sont conservées.

```bash
docker compose -f docker/docker-compose.yml down       # arrêter (données conservées)
docker compose -f docker/docker-compose.yml down -v    # tout effacer et réimporter au prochain "up"
```

## XAMPP

1. Arrêtez Docker (`down`), puis démarrez Apache et MySQL dans XAMPP.
2. La première fois : http://localhost/phpmyadmin → Importer → `backup.sql`.

Les services créent eux-mêmes les bases et les tables qui manquent.

## Mettre à jour backup.sql avant de le partager

Dans phpMyAdmin → Exporter (toutes les bases du projet), puis remplacez `backup.sql`. Il contient les comptes et les messages : ne le publiez pas.
