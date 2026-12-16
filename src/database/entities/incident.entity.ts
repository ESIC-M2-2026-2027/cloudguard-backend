import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Service } from './service.entity.js';
import { Utilisateur } from './utilisateur.entity.js';

export const PRIORITES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
export type Priorite = (typeof PRIORITES)[number];

export const STATUTS = ['OPEN', 'IN_PROGRESS', 'RESOLVED'] as const;
export type Statut = (typeof STATUTS)[number];

@Entity('incident')
@Check(
  'ck_incident_priorite',
  `priorite IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')`,
)
@Check('ck_incident_statut', `statut IN ('OPEN', 'IN_PROGRESS', 'RESOLVED')`)
export class Incident {
  @PrimaryGeneratedColumn({ name: 'id_incident' })
  id: number;

  @Column({ type: 'varchar', length: 200 })
  titre: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'varchar', length: 10 })
  priorite: Priorite;

  @Column({ type: 'varchar', length: 15, default: 'OPEN' })
  statut: Statut;

  @CreateDateColumn({ name: 'date_creation', type: 'timestamptz' })
  dateCreation: Date;

  // Renseignée au passage au statut RESOLVED (RG7).
  @Column({ name: 'date_resolution', type: 'timestamptz', nullable: true })
  dateResolution: Date | null;

  @UpdateDateColumn({ name: 'date_mise_a_jour', type: 'timestamptz' })
  dateMiseAJour: Date;

  @ManyToOne(() => Utilisateur, { nullable: false })
  @JoinColumn({ name: 'cree_id' })
  creePar: Utilisateur;

  // Affectation facultative (RG2).
  @ManyToOne(() => Utilisateur, { nullable: true })
  @JoinColumn({ name: 'affecte_id' })
  affecteA: Utilisateur | null;

  @ManyToOne(() => Service, { nullable: false })
  @JoinColumn({ name: 'id_service' })
  service: Service;
}
