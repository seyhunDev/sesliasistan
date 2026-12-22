"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { Loading } from "@/components/ui/Loader";
import { useToast } from "@/components/ui/ToastProvider";
import { useAuth } from "@/features/auth/AuthProvider";
import { canSeeAthletes } from "@/features/athletes/access";
import { PostEditor } from "@/features/posts/PostEditor";
import { RACE_KEY, freshPost, postFromRace } from "@/features/posts/postModel";
import { deletePost, loadPhoto, loadPost, savePost, setPostNews } from "@/features/posts/posts";
import { loadRaces } from "@/features/athletes/races";
import { loadAthletes } from "@/features/athletes/data";
import { todayStr } from "@/lib/utils/format";
import { goBack } from "@/lib/navTrail";
import { t as tr } from "@/lib/i18n";
import { useT } from "@/features/i18n/LangProvider";

// Tek gönderi (yeni gönderi için /posts/new)
export default function PostPage() {
  useT();
  const { user, profile } = useAuth();
  const router = useRouter();
  const owner = !!profile && profile.role !== "staff";
  useEffect(() => {
    if (profile && !owner) router.replace("/");
  }, [profile, owner, router]);
  if (!owner || !profile?.orgId || !user) return null;
  // "Kulüpten haberler" (Dikili Yelken sitesi, eski kulüp veritabanı): yalnız Seyhun'un ana hesabında (Seyhun 2026-11-27);
  // diğer ana hesaplarda (Velora'yı kullanan başka kişiler) hiç görünmez
  return <Post orgId={profile.orgId} uid={user.uid} news={canSeeAthletes(profile.email || user.email)} />;
}

function fromRace() {
  try {
    const raw = sessionStorage.getItem(RACE_KEY);
    if (raw) setTimeout(() => sessionStorage.removeItem(RACE_KEY), 1500);
    return raw ? postFromRace(JSON.parse(raw), todayStr()) : null;
  } catch {
    return null;
  }
}

function Post({ orgId, uid, news }) {
  const { id } = useParams();
  const router = useRouter();
  const toast = useToast();
  const [state, setState] = useState(null);
  const [missing, setMissing] = useState(false);
  const made = useRef("");
  useEffect(() => {
    let live = true;
    if (id === made.current) return; // yeni gönderi kaydedilince adres değişti; zaten açık
    if (id === "new") {
      Promise.resolve().then(() => live && setState({ post: fromRace() || freshPost(), photo: "" }));
    } else {
      loadPost(orgId, id).then(
        async (p) => {
          if (!p) return live && setMissing(true);
          const photo = p.hasPhoto ? await loadPhoto(orgId, p).catch(() => "") : "";
          if (live) setState({ post: p, photo, lost: p.hasPhoto && !photo });
        },
        () => live && setMissing(true),
      );
    }
    return () => {
      live = false;
    };
  }, [orgId, id]);

  const onSave = useCallback(async (p, photo) => (made.current = await savePost(orgId, uid, p, photo)), [orgId, uid]);
  const onDelete = async (p) => {
    if (p.id) await deletePost(orgId, p);
    toast("Gönderi silindi");
    goBack(router, "/posts");
  };

  const onArchive = (archived) => {
    toast(archived ? tr("Gönderi arşive kaldırıldı") : tr("Gönderi arşivden çıkarıldı"));
    goBack(router, "/posts");
  };

  const head = id === "new" ? tr("Yeni gönderi") : tr("Gönderi");
  return (
    <main className="sahne-pg dz dzp mx-auto max-w-[30rem] px-5 pb-[calc(7rem+env(safe-area-inset-bottom))]">
      {(missing || !state) && <PageHeader title={head} back="/posts" />}
      {missing ? (
        <p className="mt-6 text-center text-[0.875rem] text-mut">{tr("Gönderi bulunamadı.")}</p>
      ) : !state ? (
        <Loading label="Gönderi yükleniyor" />
      ) : (
        <PostEditor title={head} back="/posts" start={state.post} startPhoto={state.photo} photoLost={state.lost} onSave={onSave} onDelete={onDelete} onArchive={onArchive} onNews={news ? (pid, nid) => setPostNews(orgId, pid, nid) : undefined} onRaces={() => loadRaces(orgId)} onAthletes={() => loadAthletes()} />
      )}
    </main>
  );
}
