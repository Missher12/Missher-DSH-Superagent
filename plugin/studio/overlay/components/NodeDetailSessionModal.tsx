import { useEffect, useMemo, useState } from 'react';
import { MemberDetails, type MemberDetailsProps } from './MemberDetails';
import { MemberContextSnippets } from './MemberContextSnippets';
import { NativeSession } from './NativeSession';

export function NodeDetailSessionModal(props: MemberDetailsProps) {
  const { team, member, onClose, onPreviewFile } = props;
  const [expandedPanel, setExpandedPanel] = useState<'details' | 'snippets' | null>(null);
  const togglePanel = (panel: 'details' | 'snippets') =>
    setExpandedPanel(current => current === panel ? null : panel);

  useEffect(() => setExpandedPanel(null), [team.id, member.id]);
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);
  const memberDeliverables = useMemo(
    () => team.deliverables.filter((f) => f.memberId === member.id),
    [team.deliverables, member.id],
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${member.name} 节点详情与会话`}
      onClick={onClose}
      className="fixed inset-0 z-40 flex justify-end bg-slate-950/25 backdrop-blur-[2px] animate-studio-overlay"
    >
      {/* Full-Height Flush Right Frosted Glass Drawer */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full sm:w-[560px] lg:w-[620px] h-full bg-white/96 dark:bg-slate-950/96 backdrop-blur-xl border-l border-slate-200/90 dark:border-slate-800 shadow-2xl studio-pop-in flex flex-col overflow-hidden pt-2"
      >
        <MemberDetails {...props} memberDeliverables={memberDeliverables}
          open={expandedPanel === 'details'} onToggle={() => togglePanel('details')} />
        <MemberContextSnippets team={team} member={member} memberDeliverables={memberDeliverables}
          onPreviewFile={onPreviewFile} open={expandedPanel === 'snippets'} onToggle={() => togglePanel('snippets')} />
        <NativeSession member={member} />
      </div>
    </div>
  );
}
