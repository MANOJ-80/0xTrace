import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import ExperienceCard from "@/components/ExperienceCard";
import ShareCompanyButton from "@/components/ShareCompanyButton";
import { getExperienceSummaries } from "@/lib/data";
import { canonicalCompanyKey, companyNameForKey, companySlug } from "@/lib/company";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface CompanyPageProps {
  params: Promise<{ slug: string }>;
}

async function getCompanyPageData(slug: string) {
  const key = canonicalCompanyKey(slug.replace(/-/g, " "));
  if (!key) return null;

  const experiences = await getExperienceSummaries();
  const matches = experiences.filter((experience) => {
    const name = experience.company?.name || experience.company?.normalized_name;
    return canonicalCompanyKey(name) === key;
  });

  if (matches.length === 0) return null;

  const displayName = companyNameForKey(key, matches[0].company?.name);
  return { key, displayName, experiences: matches };
}

export async function generateMetadata({ params }: CompanyPageProps): Promise<Metadata> {
  const { slug } = await params;
  const company = await getCompanyPageData(slug);
  if (!company) return { title: "Company experiences not found" };

  const description = `Browse ${company.experiences.length} campus interview ${company.experiences.length === 1 ? "experience" : "experiences"} for ${company.displayName}.`;
  return {
    title: `${company.displayName} interview experiences`,
    description,
    openGraph: {
      title: `${company.displayName} interview experiences | 0xTrace`,
      description,
      type: "website",
      siteName: "0xTrace",
      url: `/share/company/${slug}`,
      images: [
        {
          url: "/og",
          width: 1200,
          height: 630,
          alt: "0xTrace campus interview experiences",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${company.displayName} interview experiences | 0xTrace`,
      description,
      images: ["/og"],
    },
  };
}

export default async function CompanyPage({ params }: CompanyPageProps) {
  const { slug } = await params;
  const company = await getCompanyPageData(slug);
  if (!company) notFound();

  const canonicalSlug = companySlug(company.displayName);
  if (slug !== canonicalSlug) permanentRedirect(`/companies/${canonicalSlug}`);

  const sortedExperiences = [...company.experiences].sort((a, b) => {
    const yearDifference = Number(b.timeline?.year || 0) - Number(a.timeline?.year || 0);
    return yearDifference || b.id.localeCompare(a.id);
  });

  return (
    <div className="space-y-6">
      <header className="page-heading">
        <div className="page-heading-copy">
          <div className="page-kicker">Company archive</div>
          <h1 className="page-title">{company.displayName} interview experiences</h1>
          <p className="page-description">
            Browse {sortedExperiences.length} campus placement {sortedExperiences.length === 1 ? "experience" : "experiences"} shared for {company.displayName}.
          </p>
        </div>
        <ShareCompanyButton companyName={company.displayName} />
      </header>

      <div className="experience-list">
        {sortedExperiences.map((experience) => (
          <ExperienceCard key={experience._id || experience.id} experience={experience} />
        ))}
      </div>
    </div>
  );
}
