import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Search, X } from 'lucide-react';
import type { CareerSortBy, RoleDiscipline } from '../types/career';
import type { JobApplicationStatus, JobPortalSource } from '../types/inbox';
import { useCareerStudioStorage } from '../hooks/useCareerStudioStorage';
import {
  buildUnifiedCareerRoles,
  filterAndSortCareerRoles,
} from '../utils/careerStudio';
import { CareerStudioView } from './CareerStudioView';
import { SnowluxLogo } from './SnowluxLogo';

interface StandaloneCareerStudioShellProps {
  onBackToLanding: () => void;
  onConnectGoogle: () => void;
  isSigningIn: boolean;
}

export const StandaloneCareerStudioShell: React.FC<StandaloneCareerStudioShellProps> = ({
  onBackToLanding,
  onConnectGoogle,
  isSigningIn,
}) => {
  const {
    manualRoles,
    roleRecords,
    resumeProfile,
    setResumeProfile,
    addManualRole,
    deleteManualRole,
    updateManualRoleStatus,
    updateRoleRecord,
  } = useCareerStudioStorage(null);

  const [activeSubView, setActiveSubView] = useState<'pipeline' | 'profile'>('pipeline');
  const [statusFilter, setStatusFilter] = useState<JobApplicationStatus | 'all'>('all');
  const [portalFilter, setPortalFilter] = useState<JobPortalSource | 'Manual' | 'all'>('all');
  const [disciplineFilter, setDisciplineFilter] = useState<RoleDiscipline | 'all'>('all');
  const [sortBy, setSortBy] = useState<CareerSortBy>('role_az');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);

  const allRoles = useMemo(
    () =>
      buildUnifiedCareerRoles({
        gmailJobs: [],
        manualRoles,
        recordsById: roleRecords,
      }),
    [manualRoles, roleRecords]
  );

  const filteredRoles = useMemo(
    () =>
      filterAndSortCareerRoles(allRoles, {
        status: statusFilter,
        portal: portalFilter,
        discipline: disciplineFilter,
        searchQuery,
        sortBy,
      }),
    [allRoles, statusFilter, portalFilter, disciplineFilter, searchQuery, sortBy]
  );

  useEffect(() => {
    if (filteredRoles.length === 0) {
      setSelectedRoleId(null);
      return;
    }
    if (!selectedRoleId || !filteredRoles.some((r) => r.id === selectedRoleId)) {
      setSelectedRoleId(filteredRoles[0].id);
    }
  }, [filteredRoles, selectedRoleId]);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#F8F9FB] text-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white px-5 py-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToLanding}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Home</span>
          </button>

          <SnowluxLogo
            variant="horizontal"
            markClassName="h-6 w-6"
            wordmarkClassName="text-base"
          />

          <span className="hidden text-slate-300 sm:inline" aria-hidden="true">
            /
          </span>
          <h1 className="hidden font-display text-sm font-bold text-slate-900 sm:inline">
            Career &amp; AI Interview Studio
          </h1>
        </div>

        {/* Search Roles & Notes */}
        <div className="relative order-3 basis-full sm:order-none sm:basis-auto sm:flex-1 sm:max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <label htmlFor="standalone-career-search" className="sr-only">
            Search roles, companies, or notes
          </label>
          <input
            id="standalone-career-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search role, company, salary, recruiter, or JD..."
            className="h-9 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] pr-8 pl-9 text-base sm:text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F2942] focus:bg-white focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onConnectGoogle}
          disabled={isSigningIn}
          className="min-h-[36px] rounded-lg bg-[#0F2942] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#163B5C] disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          {isSigningIn ? 'Connecting...' : 'Connect Gmail & Calendar'}
        </button>
      </header>

      <CareerStudioView
        allRoles={allRoles}
        filteredRoles={filteredRoles}
        selectedRoleId={selectedRoleId}
        onSelectRole={setSelectedRoleId}
        statusFilter={statusFilter}
        onChangeStatusFilter={setStatusFilter}
        portalFilter={portalFilter}
        onChangePortalFilter={setPortalFilter}
        disciplineFilter={disciplineFilter}
        onChangeDisciplineFilter={setDisciplineFilter}
        sortBy={sortBy}
        onChangeSortBy={setSortBy}
        searchQuery={searchQuery}
        isLoading={false}
        isGmailConnected={false}
        token={null}
        resumeProfile={resumeProfile}
        onChangeResumeProfile={setResumeProfile}
        activeSubView={activeSubView}
        onChangeSubView={setActiveSubView}
        onAddManualRole={(input) => {
          const id = addManualRole(input);
          setSelectedRoleId(id);
        }}
        onDeleteManualRole={deleteManualRole}
        onUpdateManualRoleStatus={updateManualRoleStatus}
        onChangeGmailJobStatus={() => {}}
        onUpdateRoleRecord={updateRoleRecord}
        scheduledEventsByThread={{}}
        onConnectGoogle={onConnectGoogle}
      />
    </div>
  );
};
