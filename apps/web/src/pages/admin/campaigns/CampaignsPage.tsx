import { CampaignOrigin } from '@nexoedu/shared';
import { Landmark, School } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  CampaignListContent,
  CreateCampaignLink,
} from '@/features/campaigns/components/CampaignListView';
import { SchoolDistrictCampaignList } from '@/features/campaigns/components/SchoolDistrictCampaignList';

const SCHOOL_TAB = 'colegio';
const DISTRICT_TAB = 'distritales';

/** Campañas del colegio y las distritales que lo alcanzan (`/admin/campaigns`). */
export function CampaignsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === DISTRICT_TAB ? DISTRICT_TAB : SCHOOL_TAB;

  // Cada pestaña tiene sus filtros y su página, así que al cambiar se limpian.
  function changeTab(value: string) {
    setSearchParams(value === DISTRICT_TAB ? { tab: DISTRICT_TAB } : {}, { replace: true });
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Campañas"
        meta={
          <span>
            Las que publica tu institución y las distritales de la Alcaldía que llegan a tus
            estudiantes.
          </span>
        }
        actions={
          tab === SCHOOL_TAB ? (
            <CreateCampaignLink origin={CampaignOrigin.INSTITUTIONAL} />
          ) : undefined
        }
      />
      <Tabs value={tab} onValueChange={(value) => changeTab(String(value))}>
        <TabsList aria-label="Tipo de campaña">
          <TabsTrigger value={SCHOOL_TAB}>
            <School aria-hidden="true" />
            Mi institución
          </TabsTrigger>
          <TabsTrigger value={DISTRICT_TAB}>
            <Landmark aria-hidden="true" />
            Distritales
          </TabsTrigger>
        </TabsList>
        <TabsContent value={SCHOOL_TAB}>
          <CampaignListContent origin={CampaignOrigin.INSTITUTIONAL} />
        </TabsContent>
        <TabsContent value={DISTRICT_TAB}>
          <SchoolDistrictCampaignList />
        </TabsContent>
      </Tabs>
    </div>
  );
}
