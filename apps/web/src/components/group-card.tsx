import { useRef, type ReactNode, type TouchEvent } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { cn } from 'cn';
import { Archive, ArchiveRestore, ChevronRight, GripVertical, MoreHorizontal } from 'lucide-react';
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '@kachingga/api';

import { Avatar, AvatarStack, MyBalance } from '@/components/kit';
import { prefetchOn } from '@/lib/use-prefetch';

export type GroupSummary = inferRouterOutputs<AppRouter>['groups']['list'][number];

/**
 * A group in "Mis grupos": tap to open it, swipe left for its actions (phones), and press and hold
 * to reorder. While `reordering` it wiggles and can only be dragged. Goes inside a `SortableContext`
 * (docs/claude/web/sensacion-de-app.md → "Reordenar los grupos").
 */
export function GroupCard({
  group,
  index,
  canReorder,
  reordering,
  swiped,
  onSwipe,
  onOpen,
  onPrefetch,
  onToggleArchived,
}: {
  group: GroupSummary;
  index: number;
  canReorder: boolean;
  reordering: boolean;
  swiped: boolean;
  onSwipe: (open: boolean) => void;
  onOpen: () => void;
  onPrefetch: () => void;
  onToggleArchived: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: group.id,
    disabled: !canReorder,
    attributes: { roleDescription: 'tarjeta para ordenar' },
  });
  const touchStartX = useRef(0);

  function handleTouchEnd(e: TouchEvent) {
    if (reordering) return;
    const delta = touchStartX.current - e.changedTouches[0].clientX;
    if (delta > 60) onSwipe(true);
    else if (delta < -20) onSwipe(false);
  }

  return (
    <li
      ref={setNodeRef}
      // Where it's being moved to. Apart from the entrance and the wiggle (the divs inside): an
      // animation that ends in `transform: none` would win over this one.
      style={{
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
        transition,
      }}
      // Bottom padding = the card's sticker edge (the li clips the swipe actions).
      className={cn(
        'relative rounded-lg pb-[3px]',
        reordering ? 'overflow-visible' : 'overflow-hidden',
        isDragging && 'z-20',
      )}
      onClick={(e) => reordering && e.stopPropagation()}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0].clientX;
      }}
      onTouchEnd={handleTouchEnd}
    >
      <div className="rise" style={{ animationDelay: `${index * 60}ms` }}>
        <div
          className={cn(
            'relative rounded-lg transition-[scale,box-shadow] duration-200',
            reordering && !isDragging && 'wiggle',
            isDragging && 'scale-[1.03] shadow-lift',
          )}
          // Out of step with each other, like on a phone's home screen.
          style={reordering ? { animationDelay: `${(index % 3) * -90}ms` } : undefined}
        >
          {/* Swipe actions (behind the card, on phones). Hidden unless swiped: pressing the card
              shrinks it and they'd show around it. `visibility` in a transition stays visible
              until the end, so they last while the card slides back. */}
          {/* Out of the keyboard and screen readers while hidden behind the card. */}
          <div
            inert={!swiped}
            className={cn(
              'absolute inset-y-0 right-0 flex items-center transition-[visibility] duration-150',
              !swiped && 'invisible',
            )}
          >
            <SwipeAction
              label={group.archivedAt ? 'Desarchivar' : 'Archivar'}
              className="bg-secondary text-secondary-foreground"
              onClick={onToggleArchived}
            >
              {group.archivedAt ? (
                <ArchiveRestore className="size-5" />
              ) : (
                <Archive className="size-5" />
              )}
            </SwipeAction>
            <SwipeAction
              label="Opciones"
              className="rounded-r-lg bg-accent text-accent-foreground"
              onClick={() => {
                onSwipe(false);
                onOpen();
              }}
            >
              <MoreHorizontal className="size-5" />
            </SwipeAction>
          </div>

          {/* Card (slides left on swipe) */}
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...(reordering ? attributes : prefetchOn(onPrefetch))}
            {...listeners}
            // Enter and Space open the group, unless it's being ordered.
            onKeyDown={reordering ? (e) => listeners?.onKeyDown?.(e) : undefined}
            onClick={(e) => {
              if (reordering) return;
              if (swiped) {
                e.stopPropagation();
                onSwipe(false);
              } else {
                onOpen();
              }
            }}
            // `translate` (not `transform`): the tap bounce of `press` uses `transform`.
            style={{ translate: swiped ? '-160px 0' : undefined }}
            className={cn(
              'press group relative z-10 block w-full touch-manipulation rounded-lg border bg-card p-5 text-left shadow-sticker [-webkit-touch-callout:none] select-none [--press-scale:0.98] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
              reordering && 'cursor-grab active:cursor-grabbing',
            )}
          >
            <span className="flex items-start justify-between gap-3">
              <Avatar
                id={group.id}
                name={group.name}
                emoji={group.emoji}
                photoUrl={group.photoUrl}
                className="size-14 rounded-lg text-2xl ring-0"
              />
              {reordering ? (
                <GripVertical aria-hidden className="mt-2 size-5 text-muted-foreground" />
              ) : (
                <ChevronRight
                  aria-hidden
                  className="mt-2 size-5 text-muted-foreground transition-transform group-hover:translate-x-1"
                />
              )}
            </span>
            <span className="mt-4 block truncate font-display text-xl font-bold">{group.name}</span>
            <MyBalance
              cents={group.myBalanceCents}
              currency={group.baseCurrency}
              className="mt-1 block font-semibold"
            />
            <span className="mt-5 flex items-center justify-between gap-3 border-t pt-4">
              <AvatarStack people={group.participants} />
              <span className="text-xs text-muted-foreground">
                {group._count.participants}{' '}
                {group._count.participants === 1 ? 'participante' : 'participantes'}
              </span>
            </span>
          </button>
        </div>
      </div>
    </li>
  );
}

function SwipeAction({
  label,
  className,
  onClick,
  children,
}: {
  label: string;
  className?: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-label={label}
      className={cn('flex h-full w-20 items-center justify-center', className)}
    >
      {children}
    </button>
  );
}
