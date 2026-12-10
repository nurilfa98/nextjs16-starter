// Nama pelaku (pembuat/pengubah data, pelaku audit) untuk ditampilkan dengan
// <UserName> (components/user-name.tsx). Akun Superadmin privat: namanya tidak
// pernah tampil ke pengguna lain, diganti "Administrator".

export type ActorName = { name: string; isActive: boolean };

export function actorDisplay(name: string | null, role: string | null, isActive: boolean | null): ActorName | null {
  if (name === null) return null;
  if (role === "SUPERADMIN") return { name: "Administrator", isActive: true };
  return { name, isActive: isActive ?? true };
}
