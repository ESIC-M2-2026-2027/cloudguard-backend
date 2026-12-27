import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('service')
export class Service {
  @PrimaryGeneratedColumn({ name: 'id_service' })
  id: number;

  @Column({ type: 'varchar', length: 100, unique: true })
  nom: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;
}
