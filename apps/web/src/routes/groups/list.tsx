import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Session } from '@supabase/supabase-js';
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import { Archive, ArchiveRestore, ArrowUpDown, Check, KeyRound, Plus, Users } from 'lucide-react';

import { ErrorState } from '@/components/error-state';
import { GroupCard, type GroupSummary } from '@/components/group-card';
import { EmptyState, Page } from '@/components/kit';
import { Button } from '@/components/ui/button';
import { useSession } from '@/lib/auth';
import { useTRPC } from '@/lib/trpc';
import { usePageTitle } from '@/lib/use-page-title';
import { inOrder, useGroupOrder } from '@/lib/use-group-order';
import { usePrefetch } from '@/lib/use-prefetch';

/** First name from the Google account ("Galo Belloponce" → "Galo"); email accounts have none. */
function firstName(session: Session | null | undefined): string | null {
  const meta: { full_name?: unknown; name?: unknown } = session?.user.user_metadata ?? {};
  const full = [meta.full_name, meta.name].find((v): v is string => typeof v === 'string') ?? '';
  return full.trim().split(/\s+/)[0] || null;
}

/** What a screen reader says while a group is moved. */
function announcements(groups: GroupSummary[]): Announcements {
  const name = (id: UniqueIdentifier) => groups.find((g) => g.id === id)?.name ?? '';
  const place = (id: UniqueIdentifier) =>
    `lugar ${groups.findIndex((g) => g.id === id) + 1} de ${groups.length}`;
  return {
    onDragStart: ({ active }) => `Moviendo ${name(active.id)}, ${place(active.id)}.`,
    onDragOver: ({ active, over }) => (over ? `${name(active.id)}: ${place(over.id)}.` : undefined),
    onDragEnd: ({ active, over }) =>
      `${name(active.id)} quedó en el ${place((over ?? active).id)}.`,
    onDragCancel: ({ active }) => `${name(active.id)} volvió a su lugar.`,
  };
}

export function GroupList() {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const prefetch = usePrefetch();
  const [showArchived, setShowArchived] = useState(false);
  const [swipedId, setSwipedId] = useState<string | null>(null);
  const [wantsReorder, setWantsReorder] = useState(false);
  const groupOrder = useGroupOrder();
  const name = firstName(useSession());
  usePageTitle(showArchived ? 'Archivados' : 'Mis grupos');

  // When showing archived, fetch all and filter to only archived
  const groups = useQuery(trpc.groups.list.queryOptions({ includeArchived: showArchived }));
  const displayGroups = showArchived
    ? (groups.data ?? []).filter((g) => g.archivedAt)
    : inOrder(groups.data ?? [], groupOrder.order);
  const canReorder = !showArchived && displayGroups.length > 1;
  const reordering = wantsReorder && canReorder;
  const isEmpty = groups.isSuccess && displayGroups.length === 0;

  const setArchived = useMutation(
    trpc.groups.setArchived.mutationOptions({
      onSuccess: () => {
        void queryClient.invalidateQueries(trpc.groups.pathFilter());
        setSwipedId(null);
      },
    }),
  );

  // Press and hold to start (moving the finger before is scrolling or swiping); once reordering,
  // almost right away.
  const hold = reordering ? 120 : 400;
  const sensors = useSensors(
    useSensor(TouchSensor, { activationConstraint: { delay: hold, tolerance: 8 } }),
    useSensor(MouseSensor, {
      activationConstraint: reordering ? { distance: 5 } : { delay: hold, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const ids = displayGroups.map((g) => g.id);
    groupOrder.save(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
  }

  // Escape leaves the mode, unless it was to cancel a move with the keyboard.
  useEffect(() => {
    if (!reordering) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) setWantsReorder(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [reordering]);

  return (
    <Page
      onClick={() => {
        setSwipedId(null);
        setWantsReorder(false);
      }}
    >
      {/* Title, actions and archived toggle: on phones the actions go full width under the title. */}
      <div className="rise flex flex-wrap items-end gap-3">
        <div className="flex-1">
          {!showArchived && (
            <p className="mb-1 font-display text-xl font-semibold">
              {reordering ? 'Arrastrá para ordenar' : name ? `¡Hola, ${name}!` : '¡Hola!'}
            </p>
          )}
          <h1 className="text-3xl font-bold lg:text-4xl">
            {showArchived ? 'Archivados' : 'Mis grupos'}
          </h1>
        </div>
        {reordering && (
          // In the place of the two buttons, same height: the list doesn't move.
          <Button
            className="order-last w-full sm:order-none sm:w-auto"
            onClick={() => setWantsReorder(false)}
          >
            <Check />
            Listo
          </Button>
        )}
        {!isEmpty && !showArchived && !reordering && (
          <div className="order-last grid w-full grid-cols-2 gap-2 sm:order-none sm:flex sm:w-auto">
            <Button asChild variant="outline" className="px-3 sm:px-5">
              <Link to="/grupos/unirme">
                <KeyRound className="hidden sm:block" />
                Unirme con código
              </Link>
            </Button>
            <Button asChild className="px-3 sm:px-5">
              <Link to="/grupos/crear">
                <Plus />
                Crear grupo
              </Link>
            </Button>
          </div>
        )}
        {canReorder && (
          <Button
            variant="ghost"
            size="icon"
            onClick={(e) => {
              e.stopPropagation();
              setSwipedId(null);
              setWantsReorder(!reordering);
            }}
            aria-label="Reordenar grupos"
            aria-pressed={reordering}
          >
            <ArrowUpDown />
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon"
          onClick={() => {
            setShowArchived(!showArchived);
            setSwipedId(null);
          }}
          aria-label={showArchived ? 'Volver a grupos' : 'Ver archivados'}
          aria-pressed={showArchived}
        >
          {showArchived ? <ArchiveRestore /> : <Archive />}
        </Button>
      </div>

      {groups.isPending && (
        <div role="status" aria-label="Cargando" className="grid gap-5 md:grid-cols-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-56 animate-pulse rounded-lg bg-muted" />
          ))}
        </div>
      )}

      {groups.isError && (
        <ErrorState message={groups.error.message} onRetry={() => groups.refetch()} />
      )}

      {isEmpty &&
        (showArchived ? (
          <EmptyState icon={Archive} title="No tenés grupos archivados" />
        ) : (
          <EmptyState
            icon={Users}
            title="Todavía no tenés grupos"
            description="Un grupo junta los gastos compartidos con tus amigos (un viaje, la casa, una salida) y calcula quién le debe a quién."
          >
            <div className="mt-6 flex w-full max-w-xs flex-col gap-3">
              <Button asChild>
                <Link to="/grupos/crear">
                  <Plus />
                  Crear grupo
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/grupos/unirme">
                  <KeyRound />
                  Unirme con código
                </Link>
              </Button>
            </div>
          </EmptyState>
        ))}

      {groups.isSuccess && displayGroups.length > 0 && (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          accessibility={{
            announcements: announcements(displayGroups),
            screenReaderInstructions: {
              draggable:
                'Para mover el grupo, apretá Espacio, usá las flechas y apretá Espacio de nuevo para soltarlo. Escape cancela.',
            },
          }}
          onDragStart={() => {
            setSwipedId(null);
            setWantsReorder(true);
          }}
          onDragEnd={handleDragEnd}
        >
          <SortableContext items={displayGroups} strategy={rectSortingStrategy}>
            <ul className="grid gap-5 md:grid-cols-2">
              {displayGroups.map((group, i) => (
                <GroupCard
                  key={group.id}
                  group={group}
                  index={i}
                  canReorder={canReorder}
                  reordering={reordering}
                  swiped={swipedId === group.id}
                  onSwipe={(open) => setSwipedId(open ? group.id : null)}
                  onOpen={() => void navigate(`/grupos/${group.id}`)}
                  onPrefetch={() => prefetch.group(group.id)}
                  onToggleArchived={() =>
                    setArchived.mutate({ groupId: group.id, archived: !group.archivedAt })
                  }
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}
    </Page>
  );
}
