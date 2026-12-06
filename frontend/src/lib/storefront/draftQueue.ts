// File d'enregistrement du brouillon de l'éditeur « Mon site », sans React
// pour pouvoir la tester avec Node seul. Une seule requête part à la fois ;
// la suivante reprend la version renvoyée par la précédente. Un conflit
// (409 : brouillon modifié ailleurs) arrête la file jusqu'au rechargement.

export interface DraftQueueDeps<D, R extends { version: number }> {
  /** Envoie le document avec la version connue ; renvoie l'état enregistré. */
  save: (document: D, version: number) => Promise<R>;
  /** Après chaque enregistrement réussi ; `idle` : plus rien n'attend. */
  saved: (data: R, idle: boolean) => void;
  /** Après un échec ; renvoie true si c'est un conflit. */
  failed: (error: unknown) => boolean;
}

export class DraftQueue<D, R extends { version: number }> {
  version = 0;
  conflict = false;
  /** Le dernier envoi a été refusé : le serveur n'a pas ce que voit le marchand. */
  rejected = false;
  private pending: D | null = null;
  private request: Promise<void> | null = null;

  constructor(private readonly deps: DraftQueueDeps<D, R>) {}

  /** Repart d'un brouillon chargé depuis le serveur. */
  reset(): void {
    this.conflict = false;
    this.rejected = false;
    this.pending = null;
  }

  /** Prend la version d'un brouillon reçu du serveur (chargé ou remis à la version publiée). */
  loaded(version: number): void {
    this.version = version;
  }

  /** Arrête la file après un conflit signalé hors d'un enregistrement (publication, chargement). */
  stop(): void {
    this.conflict = true;
    this.pending = null;
  }

  /** Retient le dernier état à enregistrer (les précédents en attente sont remplacés). */
  push(document: D): void {
    this.pending = document;
  }

  /** Oublie l'état en attente sans l'envoyer. */
  cancel(): void {
    this.pending = null;
  }

  /** Envoie l'état en attente, puis le suivant s'il en est arrivé un pendant l'envoi. */
  async flush(): Promise<void> {
    if (this.request) return this.request;
    const next = this.pending;
    if (next === null || this.conflict) return;
    this.pending = null;
    this.request = (async () => {
      try {
        const data = await this.deps.save(next, this.version);
        this.version = data.version;
        this.rejected = false;
        this.deps.saved(data, this.pending === null);
      } catch (error) {
        this.rejected = true;
        if (this.deps.failed(error)) {
          this.conflict = true;
          this.pending = null;
        }
      } finally {
        this.request = null;
      }
    })();
    await this.request;
    if (this.pending !== null && !this.conflict) await this.flush();
  }

  /** Attend que tout soit envoyé ; renvoie true si le serveur a le dernier état du marchand. */
  async settle(): Promise<boolean> {
    while ((this.pending !== null || this.request) && !this.conflict) {
      await (this.request ?? this.flush());
    }
    return !this.conflict && !this.rejected;
  }
}
