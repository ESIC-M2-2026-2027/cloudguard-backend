import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Incident } from './incident.entity.js';
import { Utilisateur } from './utilisateur.entity.js';

@Entity('historique')
export class Historique {
  @PrimaryGeneratedColumn({ name: 'id_historique' })
  id: number;

  // Ex. CREATION, CHANGEMENT_STATUT, AFFECTATION.
  @Column({ type: 'varchar', length: 50 })
  action: string;

  @CreateDateColumn({ type: 'timestamptz' })
  date: Date;

  @Column({ name: 'ancienne_valeur', type: 'text', nullable: true })
  ancienneValeur: string | null;

  @Column({ name: 'nouvelle_valeur', type: 'text', nullable: true })
  nouvelleValeur: string | null;

  @ManyToOne(() => Incident, { nullable: false })
  @JoinColumn({ name: 'id_incident' })
  incident: Incident;

  @ManyToOne(() => Utilisateur, { nullable: false })
  @JoinColumn({ name: 'change_par_id' })
  changePar: Utilisateur;
}
