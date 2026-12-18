import { Check, Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

export const ROLES = ['ADMIN', 'TECHNICIAN', 'SUPERVISOR'] as const;
export type Role = (typeof ROLES)[number];

@Entity('utilisateur')
@Check('ck_utilisateur_role', `role IN ('ADMIN', 'TECHNICIAN', 'SUPERVISOR')`)
export class Utilisateur {
  @PrimaryGeneratedColumn({ name: 'id_utilisateur' })
  id: number;

  @Column({ type: 'varchar', length: 100 })
  nom: string;

  @Column({ type: 'varchar', length: 100 })
  prenom: string;

  @Column({ type: 'varchar', length: 255, unique: true })
  email: string;

  @Column({ type: 'varchar', length: 20 })
  role: Role;

  // Hash bcrypt, jamais en clair (RG11). `select: false` : le hash n'est lu que si
  // une requête le demande explicitement, il ne peut pas fuiter dans une réponse d'API.
  @Column({ name: 'mot_de_passe', type: 'varchar', length: 255, select: false })
  motDePasse: string;
}
