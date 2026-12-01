import type {
  PersonageAwards,
  PersonageCollaborators,
  PersonageGallery,
  PersonageProfile,
  PersonageUpcomingWork,
  PersonageWorkRail,
} from "./domain";

type PersonageSection = { id: string; label: string } & (
  | { kind: "awards"; awards: PersonageAwards }
  | {
      kind: "recentWorks";
      rail: PersonageWorkRail | null;
      upcoming: PersonageUpcomingWork[];
    }
  | { kind: "representativeWorks"; rail: PersonageWorkRail }
  | { kind: "collaborators"; collaborators: PersonageCollaborators }
  | { kind: "gallery"; gallery: PersonageGallery }
);

const getPersonageSections = ({
  awards,
  collaborators,
  gallery,
  recentWorks,
  representativeWorks,
  upcomingWorks,
}: PersonageProfile): PersonageSection[] => {
  const sections: PersonageSection[] = [];

  if (awards?.awards.length) {
    sections.push({
      awards,
      id: "atv-personage-awards",
      kind: "awards",
      label: "荣誉",
    });
  }
  if (recentWorks?.works.length || upcomingWorks.length) {
    sections.push({
      id: "atv-personage-recent-works",
      kind: "recentWorks",
      label: "近作",
      rail: recentWorks,
      upcoming: upcomingWorks,
    });
  }
  if (representativeWorks?.works.length) {
    sections.push({
      id: "atv-personage-representative-works",
      kind: "representativeWorks",
      label: "作品选",
      rail: representativeWorks,
    });
  }
  if (collaborators?.collaborators.length) {
    sections.push({
      collaborators,
      id: "atv-personage-collaborators",
      kind: "collaborators",
      label: "合作",
    });
  }
  if (gallery?.images.length) {
    sections.push({
      gallery,
      id: "atv-personage-gallery",
      kind: "gallery",
      label: "图集",
    });
  }

  return sections;
};

export { getPersonageSections };
export type { PersonageSection };
