# Test suite report

Extension Chrome (Manifest V3) pour suivre une passe de tests Cypress, classer les resultats, et documenter chaque test avec commentaires et captures d'ecran.

## Fonctionnalites

- Creation d'une passe a partir d'une liste de fichiers de test (1 chemin par ligne)
- Affichage de la passe active en arborescence de repertoires
- Dossiers repliables/depliables avec memorisation de l'etat
- Statuts par test via icones:
  - `⚪` ignore
  - `🟢` succes
  - `🔴` echec
  - `✕` reset vers non teste
- Horodatage de mise a jour de statut
- Copie du nom de fichier d'un test (bouton `📋`)
- Copie de la liste des tests en echec (chemins complets)
- Resume global de la passe active:
  - `Total`
  - `⌛` non testes en `% du total`
  - `⚪` ignores en `% du total`
  - `Total testes`
  - `🟢` succes en `% du total testes`
  - `🔴` echecs en `% du total testes`
- Champs de contexte dans la passe active:
  - `Branche` (texte libre)
  - `Environnement` (liste deroulante, sans valeur par defaut):
    - `local dev`
    - `dev container`
    - `local prod`
- Resume par section parent (niveau racine de l'arborescence)
- Bloc "Informations complementaires" par test:
  - commentaire texte
  - collage d'images depuis le presse-papiers (screenshots)
  - plusieurs images par test
  - miniatures 200x200
  - apercu agrandi au clic
  - suppression image via croix `✕`
  - sauvegarde automatique
- Historique des passes
- Stockage local persistant via `chrome.storage.local` (statuts, branche, environnement, arborescence, details)

## Installation locale

1. Ouvrir `chrome://extensions`
2. Activer le mode developpeur
3. Cliquer sur `Charger l'extension non packagee`
4. Selectionner ce dossier
5. Ouvrir le popup de `Test suite report`

Pour utiliser l'extension dans une fenetre de navigation privee:

1. Ouvrir `chrome://extensions`
2. Cliquer sur `Details` dans la fiche de `Test suite report`
3. Activer `Autoriser en navigation privee`
4. Ouvrir une fenetre de navigation privee, puis cliquer sur l'icone de l'extension

## Utilisation rapide

1. Cliquer sur `Creer une passe`
2. Coller les chemins des tests (1 ligne par test)
3. Cliquer sur `Creer la passe`
4. Mettre a jour les statuts avec les icones
5. Cliquer sur le nom d'un test pour ouvrir les informations complementaires
6. Taper un commentaire et coller des captures (Ctrl+V)
7. Renseigner si besoin `Branche` et `Environnement` dans la section passe active

## Aide commande

Dans le formulaire de creation, un rappel permet de copier:

`find . -name "*.cy.ts"`