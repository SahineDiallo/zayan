"use client";
// Éditeur « Mon site » (spec §9) : à gauche les sections, le style et les
// réglages du site ; à droite l'aperçu en direct. Sur téléphone, le panneau
// prend l'écran et « Aperçu » ouvre l'aperçu en plein écran.

import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  Lightbulb,
  Plus,
} from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useVendorGammes } from "@/src/hooks/useGammes";
import { usePlans } from "@/src/hooks/usePlans";
import { useStorefrontDraft } from "@/src/hooks/useStorefrontDraft";
import type { Vendor } from "@/src/hooks/useVendor";
import {
  useVendorProductCategories,
  useVendorProducts,
} from "@/src/hooks/useVendorProducts";
import { shopLink } from "@/src/lib/shopUrl";
import {
  describeError,
  errorSectionIndex,
  newSection,
  unavailableReason,
  type StarterContext,
} from "@/src/lib/storefront/catalog";
import type {
  Section,
  SectionType,
  StorefrontDocument,
} from "@/src/lib/storefront/types";
import AddSectionGallery from "./AddSectionGallery";
import {
  EditorProvider,
  askRoom,
  planRoom,
  type DocumentLimitKey,
} from "./EditorContext";
import EditorTopBar from "./EditorTopBar";
import PreviewFrame, { type Device } from "./PreviewFrame";
import SectionForm from "./SectionForm";
import SectionList from "./SectionList";
import SiteSettingsTab from "./SiteSettingsTab";
import StyleTab from "./StyleTab";

const MAX_SECTIONS = 20;
const TABS = [
  { id: "sections", label: "Sections" },
  { id: "style", label: "Style" },
  { id: "site", label: "Réglages du site" },
] as const;
type Tab = (typeof TABS)[number]["id"];

export default function SiteEditor({ vendor }: { vendor: Vendor }) {
  const draft = useStorefrontDraft(vendor.id);
  const { products } = useVendorProducts({ isActive: true, isArchived: false });
  const { categories } = useVendorProductCategories(true);
  const { gammes } = useVendorGammes();
  const { plans } = usePlans();

  const [tab, setTab] = useState<Tab>("sections");
  const [openId, setOpenId] = useState<string | null>(null);
  const [device, setDevice] = useState<Device>("desktop");
  const [mobilePreview, setMobilePreview] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [justPublished, setJustPublished] = useState(false);

  const document = draft.document;
  const sections = useMemo(() => document?.sections ?? [], [document]);

  const context: StarterContext = useMemo(
    () => ({
      shopName: vendor.name,
      hasWhatsapp: Boolean(vendor.whatsapp_number || vendor.phone),
      categories: categories.map((category) => category.pkId),
      products: products.map((product) => product.pkId),
      gammes: gammes
        .filter((gamme) => gamme.is_active && gamme.show_on_boutique)
        .map((gamme) => gamme.pkId),
    }),
    [vendor, categories, products, gammes],
  );

  const errorList = useMemo(
    () =>
      Object.entries(draft.errors).map(([path, message]) => ({
        path,
        ...describeError(path, message, sections),
      })),
    [draft.errors, sections],
  );
  const invalidIds = useMemo(
    () =>
      new Set(
        Object.keys(draft.errors)
          .map((path) => errorSectionIndex(path))
          .filter((index): index is number => index !== null)
          .map((index) => sections[index]?.id)
          .filter(Boolean) as string[],
      ),
    [draft.errors, sections],
  );

  const { setDocument } = draft;
  const update = useCallback(
    (updater: (document: StorefrontDocument) => StorefrontDocument) => {
      setJustPublished(false);
      setDocument(updater);
    },
    [setDocument],
  );
  const updateSections = (change: (sections: Section[]) => Section[]) =>
    update((current) => ({ ...current, sections: change(current.sections) }));

  const move = (id: string, offset: -1 | 1) =>
    updateSections((list) => {
      const from = list.findIndex((section) => section.id === id);
      const to = from + offset;
      if (from < 0 || to < 0 || to >= list.length) return list;
      const next = [...list];
      [next[from], next[to]] = [next[to], next[from]];
      return next;
    });

  const add = (type: SectionType) => {
    if (!document) return;
    // Limites de l'offre comptées sur tout le document (R1).
    const limited: Partial<Record<SectionType, DocumentLimitKey>> = {
      hero: "banners",
      testimonials: "testimonials",
      products: "featured_products",
    };
    const key = limited[type];
    if (key && !askRoom(vendor, plans, document, key, 1)) return;
    const room = key ? planRoom(vendor, document, key) : Infinity;
    const section = newSection(type, {
      ...context,
      products: context.products.slice(0, Math.min(4, room)),
    });
    updateSections((list) => [...list, section]);
    setTab("sections");
    setOpenId(section.id);
  };

  const openSection = useCallback((id: string) => {
    setTab("sections");
    setOpenId(id);
    setMobilePreview(false);
  }, []);

  const publish = async () => {
    setPublishing(true);
    const ok = await draft.publish();
    setPublishing(false);
    setJustPublished(ok);
  };

  const siteUrl = vendor.status === "APPROVED" ? shopLink(vendor.slug) : null;
  const openSectionData = openId
    ? sections.find((section) => section.id === openId)
    : undefined;
  const openIndex = openSectionData ? sections.indexOf(openSectionData) : -1;
  const sectionTips = draft.advice.filter((tip) => tip.section_id === null);

  if (draft.status === "loading" && !document) {
    return (
      <div
        className="-mx-4 -mt-4 h-[calc(100dvh-8rem)] animate-pulse bg-cockpit-surface-low md:-m-8 md:h-[calc(100dvh-4rem)]"
        aria-busy="true"
      />
    );
  }
  if (!document) {
    return (
      <div className="rounded-xl border border-cockpit-outline-variant/40 p-6 text-sm text-cockpit-on-surface">
        Votre site n’a pas pu être chargé.{" "}
        <button
          type="button"
          onClick={draft.reload}
          className="font-semibold text-cockpit-primary-container underline underline-offset-4"
        >
          Réessayer
        </button>
      </div>
    );
  }

  return (
    <EditorProvider value={{ vendor, document, products, categories, gammes }}>
      <div className="-mx-4 -mb-20 -mt-4 flex h-[calc(100dvh-8rem)] flex-col font-cockpit-body md:-m-8 md:h-[calc(100dvh-4rem)]">
        <EditorTopBar
          status={draft.status}
          unpublished={draft.unpublishedChanges}
          incomplete={errorList.length > 0}
          device={device}
          onDevice={setDevice}
          publishing={publishing}
          siteUrl={siteUrl}
          onPublish={publish}
          onDiscard={() => {
            setOpenId(null);
            draft.discard();
          }}
        />

        {draft.status === "conflict" && (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-3 bg-cockpit-error-container px-4 py-2.5 text-sm text-cockpit-on-error-container"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
            <span className="flex-1">
              Ce brouillon a été modifié ailleurs (un autre onglet ou une autre
              personne).
            </span>
            <button
              type="button"
              onClick={draft.reload}
              className="font-semibold underline underline-offset-4"
            >
              Recharger
            </button>
          </div>
        )}
        {justPublished && (
          <div
            role="status"
            className="flex flex-wrap items-center gap-3 bg-cockpit-success-container px-4 py-2.5 text-sm text-cockpit-on-surface"
          >
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-cockpit-success"
              aria-hidden
            />
            <span className="flex-1 font-semibold">Votre site est à jour.</span>
            {siteUrl && (
              <a
                href={siteUrl}
                target="_blank"
                rel="noopener"
                className="font-semibold underline underline-offset-4"
              >
                Voir mon site
              </a>
            )}
          </div>
        )}
        {errorList.length > 0 && (
          <div
            role="alert"
            className="max-h-40 overflow-y-auto bg-cockpit-error-container px-4 py-2.5 text-sm text-cockpit-on-error-container"
          >
            <p className="font-semibold">À corriger avant l’enregistrement :</p>
            <ul className="mt-1 space-y-0.5">
              {errorList.map((error) => (
                <li key={error.path}>
                  {error.sectionId ? (
                    <button
                      type="button"
                      onClick={() => openSection(error.sectionId!)}
                      className="text-left underline underline-offset-4"
                    >
                      {error.place}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setTab(error.place === "Style" ? "style" : "site")
                      }
                      className="text-left underline underline-offset-4"
                    >
                      {error.place}
                    </button>
                  )}
                  {` : ${error.text}`}
                </li>
              ))}
            </ul>
          </div>
        )}
        {vendor.status !== "APPROVED" && (
          <p className="bg-cockpit-surface-low px-4 py-2 text-xs text-cockpit-on-surface-variant">
            Votre boutique n’est pas encore approuvée : votre site sera visible
            dès son approbation.
          </p>
        )}

        <div className="flex min-h-0 flex-1">
          <aside className="flex w-full min-w-0 flex-col bg-cockpit-surface-lowest lg:w-[390px] lg:shrink-0 lg:border-r lg:border-cockpit-outline-variant/30">
            <div
              role="tablist"
              aria-label="Réglages du site"
              className="flex gap-1 border-b border-cockpit-outline-variant/30 px-3 pt-2"
            >
              {TABS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  onClick={() => setTab(item.id)}
                  className={`-mb-px border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors ${
                    tab === item.id
                      ? "border-cockpit-primary-container text-cockpit-on-surface"
                      : "border-transparent text-cockpit-on-surface-variant hover:text-cockpit-on-surface"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div
              role="tabpanel"
              className="min-h-0 flex-1 overflow-y-auto p-4 pb-24 lg:pb-6"
            >
              {tab === "sections" && openSectionData && (
                <SectionForm
                  key={openSectionData.id}
                  section={openSectionData}
                  index={openIndex}
                  errors={draft.errors}
                  onChange={(next) =>
                    updateSections((list) =>
                      list.map((section) =>
                        section.id === next.id ? next : section,
                      ),
                    )
                  }
                  onBack={() => setOpenId(null)}
                />
              )}
              {tab === "sections" && !openSectionData && (
                <div className="space-y-4">
                  <p className="text-sm text-cockpit-on-surface-variant">
                    Les sections de votre page d’accueil, de haut en bas.
                  </p>
                  {sectionTips.map((tip) => (
                    <p
                      key={tip.message}
                      className="flex gap-2 rounded-lg bg-cockpit-warning-container/60 px-3 py-2 text-xs leading-relaxed text-cockpit-on-surface"
                    >
                      <Lightbulb
                        className="mt-0.5 h-3.5 w-3.5 shrink-0"
                        aria-hidden
                      />
                      {tip.message}
                    </p>
                  ))}
                  {sections.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-cockpit-outline-variant/60 px-4 py-8 text-center text-sm text-cockpit-on-surface-variant">
                      Votre page d’accueil est vide. Commencez par une grande
                      bannière.
                    </p>
                  ) : (
                    <SectionList
                      sections={sections}
                      invalidIds={invalidIds}
                      onReorder={(next) => updateSections(() => next)}
                      onMove={move}
                      onToggle={(id) =>
                        updateSections((list) =>
                          list.map((section) =>
                            section.id === id
                              ? { ...section, hidden: !section.hidden }
                              : section,
                          ),
                        )
                      }
                      onDelete={(id) => {
                        if (openId === id) setOpenId(null);
                        updateSections((list) =>
                          list.filter((section) => section.id !== id),
                        );
                      }}
                      onOpen={openSection}
                    />
                  )}
                  <button
                    type="button"
                    disabled={sections.length >= MAX_SECTIONS}
                    onClick={() => setGalleryOpen(true)}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-cockpit-primary-container/60 text-sm font-semibold text-cockpit-primary-container hover:bg-cockpit-primary-container/5 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" aria-hidden />
                    Ajouter une section
                  </button>
                  {sections.length >= MAX_SECTIONS && (
                    <p className="text-center text-xs text-cockpit-on-surface-variant">
                      Une page d’accueil compte au plus vingt sections.
                    </p>
                  )}
                </div>
              )}
              {tab === "style" && (
                <StyleTab
                  document={document}
                  onChange={(next) => update(() => next)}
                />
              )}
              {tab === "site" && (
                <SiteSettingsTab
                  document={document}
                  errors={draft.errors}
                  onChange={(next) => update(() => next)}
                />
              )}
            </div>
          </aside>

          <div className="hidden min-w-0 flex-1 bg-cockpit-surface-low lg:block">
            <PreviewFrame
              document={document}
              selectedId={openId}
              device={device}
              onSelect={openSection}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMobilePreview(true)}
          className="fixed bottom-20 right-4 z-30 inline-flex h-12 items-center gap-2 rounded-full bg-cockpit-on-surface px-5 text-sm font-semibold text-cockpit-surface-lowest shadow-lg lg:hidden"
        >
          <Eye className="h-4 w-4" aria-hidden />
          Aperçu
        </button>
        {mobilePreview && (
          <div
            className="fixed inset-0 z-50 flex flex-col bg-cockpit-surface-low lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Aperçu de votre site"
          >
            <div className="flex h-14 shrink-0 items-center border-b border-cockpit-outline-variant/30 bg-cockpit-surface-lowest px-2">
              <button
                type="button"
                onClick={() => setMobilePreview(false)}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-cockpit-on-surface"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden />
                Retour à l’édition
              </button>
            </div>
            <div className="min-h-0 flex-1">
              <PreviewFrame
                document={document}
                selectedId={openId}
                device="fill"
                onSelect={openSection}
              />
            </div>
          </div>
        )}

        <AddSectionGallery
          open={galleryOpen}
          brandColor={document.brand_color}
          unavailable={(type) => unavailableReason(type, context)}
          onAdd={add}
          onClose={() => setGalleryOpen(false)}
        />
      </div>
    </EditorProvider>
  );
}
