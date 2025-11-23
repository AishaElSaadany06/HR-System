import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import {
  StructureRequestStatus,
  StructureRequestType,
} from '../enums/organization-structure.enums';
import { EmployeeProfile } from '../../employee-profile/models/employee-profile.schema';

export type StructureChangeRequestDocument =
  HydratedDocument<StructureChangeRequest>;

@Schema({ collection: 'structure_change_requests', timestamps: true })
export class StructureChangeRequest {
  @Prop({ type: Types.ObjectId, auto: true })
  _id: Types.ObjectId;

  @Prop({ type: String, required: true, unique: true })
  requestNumber: string;

  @Prop({ type: Types.ObjectId, ref: 'EmployeeProfile', required: true })
  requestedByEmployeeId: Types.ObjectId;

  @Prop({
    type: String,
    enum: Object.values(StructureRequestType),
    required: true,
  })
  requestType: StructureRequestType;

  @Prop({ type: Types.ObjectId })
  targetDepartmentId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId })
  targetPositionId?: Types.ObjectId;

  // REQ-OSM-03/04: Specific fields for position updates
  @Prop({ type: Types.ObjectId, ref: 'Position' })
  reportingTo?: Types.ObjectId; // New reporting line

  @Prop({ type: String })
  jobKey?: string; // Updated job key

  @Prop({ type: Types.ObjectId, ref: 'payGrade' })
  payGrade?: Types.ObjectId; // Updated pay grade

  @Prop({ type: String })
  title?: string; // Updated position title

  @Prop({ type: Types.ObjectId, ref: 'Department' })
  departmentId?: Types.ObjectId; // Updated department

  @Prop({ type: String })
  costCenter?: string; // Updated cost center

  @Prop({ type: String })
  details?: string; // Generic details for other change types

  @Prop({ type: String })
  reason?: string;

  @Prop({
    type: String,
    enum: Object.values(StructureRequestStatus),
    default: StructureRequestStatus.DRAFT,
  })
  status: StructureRequestStatus;

  @Prop({ type: Types.ObjectId, ref: 'EmployeeProfile' })
  submittedByEmployeeId?: Types.ObjectId;

  @Prop({ type: Date })
  submittedAt?: Date;
}

export const StructureChangeRequestSchema = SchemaFactory.createForClass(
  StructureChangeRequest,
);
