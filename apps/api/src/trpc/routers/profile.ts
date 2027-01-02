import { TRPCError } from '@trpc/server'
import { z } from 'zod'
import { prisma } from '../../db'
import { deletePhoto, photoUrl } from '../../lib/photos'
import { signedInRecently } from '../../lib/session'
import { getSupabase } from '../../lib/supabase'
import { paymentAlias } from '../../schemas'
import { protectedProcedure, router } from '../init'

export const profileRouter = router({
  // The logged-in user's settings. Today: the alias/CVU used in every group (unless a group overrides it).
  get: protectedProcedure.query(async ({ ctx }) => {
    const profile = await prisma.userProfile.findUnique({ where: { userId: ctx.user.id } })
    return { paymentAlias: profile?.paymentAlias ?? null, photoUrl: photoUrl(profile?.photoKey) }
  }),

  update: protectedProcedure.input(z.object({ paymentAlias })).mutation(async ({ ctx, input }) => {
    const profile = await prisma.userProfile.upsert({
      where: { userId: ctx.user.id },
      create: { userId: ctx.user.id, paymentAlias: input.paymentAlias },
      update: { paymentAlias: input.paymentAlias },
    })
    return { paymentAlias: profile.paymentAlias }
  }),

  // Deletes the caller's account (no input: only ever the caller's). Their participants stay in
  // every group without account (name, expenses, payments and balances untouched); what is only
  // theirs goes (account alias and photo, group aliases and mutes, saved filters, their
  // notifications and devices). `createdById` fields stay as history.
  // DB first, then Supabase: a deleted account is never still linked to a group, and the DB part
  // is idempotent, so retrying after a Supabase failure just finishes the job.
  // Only right after signing in again (password or Google, `lib/session.ts`): a session left open
  // (a borrowed phone, a stolen token) isn't enough. The web signs in again just before calling this.
  deleteAccount: protectedProcedure.mutation(async ({ ctx }) => {
    if (!signedInRecently(ctx.signedInAt)) {
      throw new TRPCError({ code: 'FORBIDDEN', message: 'Para borrar tu cuenta, primero confirmá que sos vos.' })
    }
    const userId = ctx.user.id
    const photo = (await prisma.userProfile.findUnique({ where: { userId }, select: { photoKey: true } }))?.photoKey
    await prisma.$transaction([
      prisma.participant.updateMany({
        where: { userId },
        data: { userId: null, paymentAlias: null, notificationsMuted: false, listPosition: null },
      }),
      prisma.userProfile.deleteMany({ where: { userId } }),
      prisma.savedFilter.deleteMany({ where: { userId } }),
      prisma.notification.deleteMany({ where: { userId } }),
      prisma.pushSubscription.deleteMany({ where: { userId } }),
    ])
    await deletePhoto(photo)
    // Soft delete: they can't sign in again and their tokens stop working. Irreversible.
    const { error } = await getSupabase().auth.admin.deleteUser(userId, true)
    if (error) {
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'No se pudo terminar de borrar la cuenta. Intentá de nuevo.',
        cause: error,
      })
    }
    return { ok: true }
  }),
})
