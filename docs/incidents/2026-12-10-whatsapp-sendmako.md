# Les messages WhatsApp ne partent plus (10/12/2026)

## Le symptôme

Depuis le 9/12 vers 22 h 30, Zayan n’envoie plus aucun message WhatsApp : ni aux clientes (commande confirmée, livreur en route, colis livré), ni aux boutiques (nouvelle commande, paiement reçu), ni aux livreurs, ni aux membres d’équipe invités. Le dernier envoi réussi date du 9/12 à 21 h 49.

Le reste du site fonctionne. Quand un message ne part pas, l’écran le signale et affiche ce qu’il fallait transmettre (par exemple le mot de passe temporaire d’un livreur), pour que la boutique le donne elle-même.

Chaque envoi est enregistré dans l’admin Django (« Messages WhatsApp envoyés ») avec la réponse de Sendmako. Tous les envois depuis le 9/12 au soir ont la même : `{"success": false, "message": "bad-request"}`.

## Ce qui a été vérifié

| Essai | Résultat |
|---|---|
| Configuration du serveur (`whatsapp_test --sessions`) | Clé présente, la session du `.env` est la session connectée chez Sendmako. |
| Changement de numéro et de session Sendmako | Même erreur avec le nouveau numéro et la nouvelle session. |
| Plusieurs destinataires | Même erreur pour tous. |
| Numéro avec ou sans « + », avec ou sans `session_id` | HTTP 422 `bad-request` dans tous les cas. |
| Demande sans le champ `type` | HTTP 400 « type: This field is required » : Sendmako valide bien la demande de Zayan, l’échec arrive après la validation. |
| Destinataire qui écrit d’abord au numéro de Zayan | Même erreur : ce n’est pas un blocage des nouvelles conversations par WhatsApp. |
| Demande identique à celle de LifeBeauty, qui utilise Sendmako sans problème (même adresse, mêmes champs, mêmes en-têtes) | HTTP 422 `bad-request`. |

À noter : jusqu’au 10/12 à 13 h 40, Sendmako répondait HTTP 200 avec `success: false` ; depuis 15 h 29, il répond HTTP 422.

## Conclusion

Le code de Zayan n’est pas en cause : sa demande est conforme à la documentation de Sendmako et identique à celle de LifeBeauty, qui fonctionne. Ce qui distingue les deux projets, c’est le compte Sendmako (clé API et session).

La panne a commencé d’un coup, quels que soient le numéro, la session et le destinataire. La piste principale est donc l’abonnement du compte Sendmako de Zayan : fin de la période d’essai, formule ou limite de messages atteinte.

## Prochaines étapes

1. Vérifier l’abonnement du compte Sendmako de Zayan (formule, fin de l’essai, messages restants) et le comparer avec celui de LifeBeauty.
2. Depuis le compte de LifeBeauty, envoyer un message à la main au même destinataire de test : s’il arrive, seul le compte de Zayan bloque.
3. Si l’abonnement est en règle, écrire au support de Sendmako avec l’heure du début de la panne et la réponse `422 bad-request`.

Si le compte ne peut pas être réparé, il faudra choisir ensemble une autre solution :

- payer la formule du compte de Zayan ;
- créer la session de Zayan dans le compte de LifeBeauty, si sa formule accepte plusieurs numéros (les deux projets partageraient alors le même compte) ;
- passer à une autre passerelle du même genre (même risque de blocage par WhatsApp) ;
- passer à l’API officielle WhatsApp de Meta (pas de blocage, mais vérification de l’entreprise par Meta et modèles de messages à faire valider).

Aucun changement de code n’est nécessaire pour les deux premières : il suffit de mettre à jour le `.env` du serveur et de redémarrer uWSGI.

## Commandes de diagnostic

À lancer sur le serveur :

```
sudo -iu zayan-user bash -c 'cd /var/www/zayan && .venv/bin/python manage.py whatsapp_test --sessions'
sudo -iu zayan-user bash -c 'cd /var/www/zayan && .venv/bin/python manage.py whatsapp_test --recent'
sudo -iu zayan-user bash -c 'cd /var/www/zayan && .venv/bin/python manage.py whatsapp_test <numéro>'
```

`--sessions` montre les sessions du compte et celle qu’utilise Zayan, `--recent` les derniers envois avec la réponse de Sendmako, et `<numéro>` envoie un message de test. Aucune n’affiche la clé API.
