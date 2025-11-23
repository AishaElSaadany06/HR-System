import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Department, DepartmentDocument } from './models/department.schema';
import { Position, PositionDocument } from './models/position.schema';
import {
  PositionAssignment,
  PositionAssignmentDocument,
} from './models/position-assignment.schema';
import {
  StructureChangeRequest,
  StructureChangeRequestDocument,
} from './models/structure-change-request.schema';
import {
  StructureApproval,
  StructureApprovalDocument,
} from './models/structure-approval.schema';
import {
  StructureChangeLog,
  StructureChangeLogDocument,
} from './models/structure-change-log.schema';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';
import { CreatePositionDto } from './dto/create-position.dto';
import { UpdatePositionDto } from './dto/update-position.dto';
import { DelimitPositionDto } from './dto/delimit-position.dto';
import { SubmitChangeRequestDto } from './dto/submit-change-request.dto';
import { ApproveChangeRequestDto } from './dto/approve-change-request.dto';
import { PositionStatus } from './enums/organization-structure.enums';
import {
  StructureRequestStatus,
  StructureRequestType,
  ApprovalDecision,
  ChangeLogAction,
} from './enums/organization-structure.enums';
import { HierarchyBuilder, PositionWithSubordinates } from './utils/hierarchy-builder';
import { EmployeeProfileStub } from './utils/integration-stubs';
import { PayrollStub } from './utils/integration-stubs';

@Injectable()
export class OrganizationStructureService {
  constructor(
    @InjectModel(Department.name)
    private departmentModel: Model<DepartmentDocument>,
    @InjectModel(Position.name)
    private positionModel: Model<PositionDocument>,
    @InjectModel(PositionAssignment.name)
    private positionAssignmentModel: Model<PositionAssignmentDocument>,
    @InjectModel(StructureChangeRequest.name)
    private changeRequestModel: Model<StructureChangeRequestDocument>,
    @InjectModel(StructureApproval.name)
    private approvalModel: Model<StructureApprovalDocument>,
    @InjectModel(StructureChangeLog.name)
    private changeLogModel: Model<StructureChangeLogDocument>,
    private employeeProfileStub: EmployeeProfileStub,
    private payrollStub: PayrollStub,
  ) {}

  // ==================== DEPARTMENT METHODS ====================

  /**
   * REQ-OSM-01: Create department
   * BR-5: Unique ID for entities
   * BR-30: Creation requires Cost Center
   */
  async createDepartment(
    createDto: CreateDepartmentDto,
    requesterId?: string,
  ): Promise<Department> {
    // BR-5: Check unique deptId
    const existingDept = await this.departmentModel.findOne({
      $or: [{ deptId: createDto.deptId }, { code: createDto.code }],
    });

    if (existingDept) {
      throw new ConflictException(
        `Department with deptId ${createDto.deptId} or code ${createDto.code} already exists`,
      );
    }

    const department = new this.departmentModel(createDto);
    const saved = await department.save();

    // BR-22: Audit logging
    await this.logChange(
      ChangeLogAction.CREATED,
      'Department',
      saved._id,
      requesterId,
      'Department created',
      undefined,
      saved.toObject(),
    );

    return saved;
  }

  /**
   * REQ-OSM-02: Update department
   */
  async updateDepartment(
    id: string,
    updateDto: UpdateDepartmentDto,
    requesterId?: string,
  ): Promise<Department> {
    const department = await this.departmentModel.findById(id);
    if (!department) {
      throw new NotFoundException(`Department with ID ${id} not found`);
    }

    const beforeSnapshot = department.toObject();

    // Check for unique constraints if updating code or deptId
    if (updateDto.code || updateDto.deptId) {
      const existing = await this.departmentModel.findOne({
        $or: [
          updateDto.code ? { code: updateDto.code } : {},
          updateDto.deptId ? { deptId: updateDto.deptId } : {},
        ],
        _id: { $ne: id },
      });

      if (existing) {
        throw new ConflictException(
          'Department with this code or deptId already exists',
        );
      }
    }

    Object.assign(department, updateDto);
    const updated = await department.save();

    // BR-22: Audit logging
    await this.logChange(
      ChangeLogAction.UPDATED,
      'Department',
      updated._id,
      requesterId,
      'Department updated',
      beforeSnapshot,
      updated.toObject(),
    );

    return updated;
  }

  async getDepartment(id: string): Promise<Department> {
    const department = await this.departmentModel.findById(id);
    if (!department) {
      throw new NotFoundException(`Department with ID ${id} not found`);
    }
    return department;
  }

  async getAllDepartments(): Promise<Department[]> {
    return this.departmentModel.find().exec();
  }

  // ==================== POSITION METHODS ====================

  /**
   * REQ-OSM-01: Create position
   * BR-5: Unique ID for entities
   * BR-10: Position must have JobKey, PayGrade, Dept ID
   * BR-30: Creation requires Cost Center and Reporting Manager (if not top-level)
   */
  async createPosition(
    createDto: CreatePositionDto,
    requesterId?: string,
  ): Promise<Position> {
    // BR-5: Check unique positionId
    const existingPos = await this.positionModel.findOne({
      $or: [{ positionId: createDto.positionId }, { code: createDto.code }],
    });

    if (existingPos) {
      throw new ConflictException(
        `Position with positionId ${createDto.positionId} or code ${createDto.code} already exists`,
      );
    }

    // BR-10: Validate department exists
    const department = await this.departmentModel.findById(
      createDto.departmentId,
    );
    if (!department) {
      throw new NotFoundException(
        `Department with ID ${createDto.departmentId} not found`,
      );
    }

    // BR-10: Validate pay grade exists (via Payroll stub)
    const payGradeValid = await this.payrollStub.validatePayGrade(
      createDto.payGradeId,
    );
    if (!payGradeValid) {
      throw new BadRequestException(
        `Pay grade with ID ${createDto.payGradeId} is invalid`,
      );
    }

    // BR-30: Validate reporting manager if provided
    if (createDto.reportsToPositionId) {
      const reportingPosition = await this.positionModel.findById(
        createDto.reportsToPositionId,
      );
      if (!reportingPosition) {
        throw new NotFoundException(
          `Reporting position with ID ${createDto.reportsToPositionId} not found`,
        );
      }
    }

    const position = new this.positionModel({
      ...createDto,
      status: createDto.status || PositionStatus.VACANT,
    });
    const saved = await position.save();

    // BR-22: Audit logging
    await this.logChange(
      ChangeLogAction.CREATED,
      'Position',
      saved._id,
      requesterId,
      'Position created',
      undefined,
      saved.toObject(),
    );

    return saved;
  }

  /**
   * REQ-OSM-02: Update position
   * REQ-OSM-09: Prevent circular reporting lines
   */
  async updatePosition(
    id: string,
    updateDto: UpdatePositionDto,
    requesterId?: string,
  ): Promise<Position> {
    const position = await this.positionModel.findById(id);
    if (!position) {
      throw new NotFoundException(`Position with ID ${id} not found`);
    }

    const beforeSnapshot = position.toObject();

    // Check for unique constraints if updating code or positionId
    if (updateDto.code || updateDto.positionId) {
      const existing = await this.positionModel.findOne({
        $or: [
          updateDto.code ? { code: updateDto.code } : {},
          updateDto.positionId ? { positionId: updateDto.positionId } : {},
        ],
        _id: { $ne: id },
      });

      if (existing) {
        throw new ConflictException(
          'Position with this code or positionId already exists',
        );
      }
    }

    // Validate department if updating
    if (updateDto.departmentId) {
      const department = await this.departmentModel.findById(
        updateDto.departmentId,
      );
      if (!department) {
        throw new NotFoundException(
          `Department with ID ${updateDto.departmentId} not found`,
        );
      }
    }

    // Validate pay grade if updating
    if (updateDto.payGradeId) {
      const payGradeValid = await this.payrollStub.validatePayGrade(
        updateDto.payGradeId,
      );
      if (!payGradeValid) {
        throw new BadRequestException(
          `Pay grade with ID ${updateDto.payGradeId} is invalid`,
        );
      }
    }

    // REQ-OSM-09: Prevent circular reporting lines
    if (updateDto.reportsToPositionId) {
      await this.validateNoCircularReporting(
        id,
        updateDto.reportsToPositionId,
      );
    }

    Object.assign(position, updateDto);
    const updated = await position.save();

    // BR-22: Audit logging
    await this.logChange(
      ChangeLogAction.UPDATED,
      'Position',
      updated._id,
      requesterId,
      'Position updated',
      beforeSnapshot,
      updated.toObject(),
    );

    return updated;
  }

  /**
   * REQ-OSM-09: Validate no circular reporting lines
   */
  private async validateNoCircularReporting(
    positionId: string,
    newReportsToId: string,
  ): Promise<void> {
    // Check if the new reporting position would create a cycle
    const visited = new Set<string>();
    let current: string | undefined = newReportsToId;

    while (current) {
      if (current === positionId) {
        throw new BadRequestException(
          'Circular reporting line detected. Cannot set this reporting relationship.',
        );
      }

      if (visited.has(current)) {
        break; // Already checked this path
      }

      visited.add(current);

      const position = await this.positionModel
        .findById(current)
        .select('reportsToPositionId')
        .lean()
        .exec();

      if (!position || !position.reportsToPositionId) {
        break; // Reached top of hierarchy
      }

      current = position.reportsToPositionId.toString();
    }
  }

  async getPosition(id: string): Promise<Position> {
    const position = await this.positionModel.findById(id);
    if (!position) {
      throw new NotFoundException(`Position with ID ${id} not found`);
    }
    return position;
  }

  async getAllPositions(): Promise<Position[]> {
    return this.positionModel.find().exec();
  }

  /**
   * REQ-OSM-05: Deactivate position
   * BR-12: Positions with historical employee assignments cannot be deleted
   * BR-37: Historical records must be preserved using delimiting
   */
  async deactivatePosition(
    id: string,
    requesterId?: string,
  ): Promise<Position> {
    const position = await this.positionModel.findById(id);
    if (!position) {
      throw new NotFoundException(`Position with ID ${id} not found`);
    }

    // BR-12: Check if position has historical assignments
    const hasAssignments = await this.positionAssignmentModel
      .findOne({ positionId: position._id })
      .exec();

    if (hasAssignments) {
      throw new BadRequestException(
        'Position has historical employee assignments. Use delimit instead of deactivate.',
      );
    }

    const beforeSnapshot = position.toObject();
    position.isActive = false;
    position.status = PositionStatus.INACTIVE;
    const updated = await position.save();

    // BR-22: Audit logging
    await this.logChange(
      ChangeLogAction.DEACTIVATED,
      'Position',
      updated._id,
      requesterId,
      'Position deactivated',
      beforeSnapshot,
      updated.toObject(),
    );

    return updated;
  }

  /**
   * REQ-OSM-05: Delimit position
   * BR-12: Positions with historical employee assignments cannot be deleted
   * BR-37: Delimiting requires effectiveEnd date
   */
  async delimitPosition(
    id: string,
    delimitDto: DelimitPositionDto,
    requesterId?: string,
  ): Promise<Position> {
    const position = await this.positionModel.findById(id);
    if (!position) {
      throw new NotFoundException(`Position with ID ${id} not found`);
    }

    const beforeSnapshot = position.toObject();

    // BR-37: Set effectiveEnd date
    position.effectiveEnd = new Date(delimitDto.effectiveEnd);
    position.status = PositionStatus.DELIMITED;
    position.isActive = false;

    const updated = await position.save();

    // BR-22: Audit logging
    await this.logChange(
      ChangeLogAction.DEACTIVATED,
      'Position',
      updated._id,
      requesterId,
      `Position delimited. Reason: ${delimitDto.reason}`,
      beforeSnapshot,
      updated.toObject(),
    );

    return updated;
  }

  // ==================== HIERARCHY METHODS ====================

  /**
   * REQ-SANV-01: Get full organizational hierarchy
   * BR-24: Organizational structure must be viewable as a graphical chart
   */
  async getFullHierarchy(): Promise<PositionWithSubordinates[]> {
    const positions = await this.positionModel
      .find({ isActive: true })
      .populate('departmentId', 'name code')
      .populate('payGradeId', 'grade')
      .exec();

    return HierarchyBuilder.buildFullHierarchy(positions);
  }

  /**
   * REQ-SANV-02: Get subtree for manager
   * BR-41: Access must be role-based
   */
  async getSubtree(
    managerId: string,
  ): Promise<PositionWithSubordinates | null> {
    const positions = await this.positionModel
      .find({ isActive: true })
      .populate('departmentId', 'name code')
      .populate('payGradeId', 'grade')
      .exec();

    return HierarchyBuilder.getSubtree(positions, managerId);
  }

  // ==================== CHANGE REQUEST METHODS ====================

  /**
   * REQ-OSM-03: Submit change request
   * BR-36: All changes must be made via workflow approval
   */
  async submitChangeRequest(
    submitDto: SubmitChangeRequestDto,
    requestedByEmployeeId: string,
  ): Promise<StructureChangeRequest> {
    // Validate employee exists
    const employeeExists = await this.employeeProfileStub.employeeExists(
      requestedByEmployeeId,
    );
    if (!employeeExists) {
      throw new NotFoundException(
        `Employee with ID ${requestedByEmployeeId} not found`,
      );
    }

    // Validate target entities exist
    if (submitDto.targetPositionId) {
      const position = await this.positionModel.findById(
        submitDto.targetPositionId,
      );
      if (!position) {
        throw new NotFoundException(
          `Position with ID ${submitDto.targetPositionId} not found`,
        );
      }
    }

    if (submitDto.targetDepartmentId) {
      const department = await this.departmentModel.findById(
        submitDto.targetDepartmentId,
      );
      if (!department) {
        throw new NotFoundException(
          `Department with ID ${submitDto.targetDepartmentId} not found`,
        );
      }
    }

    // REQ-OSM-09: Validate no circular reporting if updating reporting line
    if (
      submitDto.requestType === StructureRequestType.UPDATE_POSITION &&
      submitDto.reportingTo &&
      submitDto.targetPositionId
    ) {
      await this.validateNoCircularReporting(
        submitDto.targetPositionId,
        submitDto.reportingTo,
      );
    }

    // Generate unique request number
    const requestNumber = await this.generateRequestNumber();

    const changeRequest = new this.changeRequestModel({
      ...submitDto,
      requestNumber,
      requestedByEmployeeId: new Types.ObjectId(requestedByEmployeeId),
      status: StructureRequestStatus.DRAFT,
    });

    const saved = await changeRequest.save();

    // BR-22: Audit logging
    await this.logChange(
      ChangeLogAction.CREATED,
      'StructureChangeRequest',
      saved._id,
      requestedByEmployeeId,
      'Change request submitted',
      undefined,
      saved.toObject(),
    );

    return saved;
  }

  /**
   * REQ-OSM-04: Approve/Reject change request
   * BR-36: All changes must be made via workflow approval
   */
  async approveChangeRequest(
    requestId: string,
    approveDto: ApproveChangeRequestDto,
    approverEmployeeId: string,
  ): Promise<StructureChangeRequest> {
    const changeRequest = await this.changeRequestModel.findById(requestId);
    if (!changeRequest) {
      throw new NotFoundException(
        `Change request with ID ${requestId} not found`,
      );
    }

    if (changeRequest.status !== StructureRequestStatus.SUBMITTED) {
      throw new BadRequestException(
        `Change request must be in SUBMITTED status to be approved/rejected. Current status: ${changeRequest.status}`,
      );
    }

    // Validate approver exists
    const approverExists = await this.employeeProfileStub.employeeExists(
      approverEmployeeId,
    );
    if (!approverExists) {
      throw new NotFoundException(
        `Approver employee with ID ${approverEmployeeId} not found`,
      );
    }

    // Create approval record
    const approval = new this.approvalModel({
      changeRequestId: changeRequest._id,
      approverEmployeeId: new Types.ObjectId(approverEmployeeId),
      decision: approveDto.decision,
      decidedAt: new Date(),
      comments: approveDto.comments,
    });

    await approval.save();

    // Update request status
    if (approveDto.decision === ApprovalDecision.APPROVED) {
      changeRequest.status = StructureRequestStatus.APPROVED;

      // Apply the change
      await this.applyChangeRequest(changeRequest, approverEmployeeId);

      changeRequest.status = StructureRequestStatus.IMPLEMENTED;
    } else {
      changeRequest.status = StructureRequestStatus.REJECTED;
    }

    const updated = await changeRequest.save();

    // BR-22: Audit logging
    await this.logChange(
      ChangeLogAction.UPDATED,
      'StructureChangeRequest',
      updated._id,
      approverEmployeeId,
      `Change request ${approveDto.decision}`,
      undefined,
      updated.toObject(),
    );

    return updated;
  }

  /**
   * Apply approved change request
   */
  private async applyChangeRequest(
    changeRequest: StructureChangeRequestDocument,
    appliedBy: string,
  ): Promise<void> {
    switch (changeRequest.requestType) {
      case StructureRequestType.UPDATE_POSITION:
        if (changeRequest.targetPositionId) {
          const updateData: any = {};
          if (changeRequest.reportingTo) {
            updateData.reportsToPositionId = changeRequest.reportingTo;
          }
          if (changeRequest.jobKey) {
            updateData.jobKey = changeRequest.jobKey;
          }
          if (changeRequest.payGrade) {
            updateData.payGradeId = changeRequest.payGrade;
          }
          if (changeRequest.title) {
            updateData.title = changeRequest.title;
          }
          if (changeRequest.departmentId) {
            updateData.departmentId = changeRequest.departmentId;
          }
          if (changeRequest.costCenter) {
            updateData.costCenter = changeRequest.costCenter;
          }

          await this.updatePosition(
            changeRequest.targetPositionId.toString(),
            updateData,
            appliedBy,
          );
        }
        break;

      case StructureRequestType.UPDATE_DEPARTMENT:
        if (changeRequest.targetDepartmentId) {
          const updateData: any = {};
          if (changeRequest.costCenter) {
            updateData.costCenter = changeRequest.costCenter;
          }
          if (changeRequest.details) {
            // Parse details for department updates if needed
            updateData.description = changeRequest.details;
          }

          await this.updateDepartment(
            changeRequest.targetDepartmentId.toString(),
            updateData,
            appliedBy,
          );
        }
        break;

      default:
        // Other request types can be handled here
        break;
    }
  }

  async getChangeRequest(id: string): Promise<StructureChangeRequest> {
    const request = await this.changeRequestModel
      .findById(id)
      .populate('requestedByEmployeeId', 'employeeNumber')
      .exec();

    if (!request) {
      throw new NotFoundException(`Change request with ID ${id} not found`);
    }

    return request;
  }

  async getAllChangeRequests(): Promise<StructureChangeRequest[]> {
    return this.changeRequestModel
      .find()
      .populate('requestedByEmployeeId', 'employeeNumber')
      .exec();
  }

  // ==================== HELPER METHODS ====================

  /**
   * Generate unique request number
   */
  private async generateRequestNumber(): Promise<string> {
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 1000);
    return `REQ-${timestamp}-${random}`;
  }

  /**
   * BR-22: Audit logging with timestamp and user ID
   */
  private async logChange(
    action: ChangeLogAction,
    entityType: string,
    entityId: Types.ObjectId,
    performedByEmployeeId?: string,
    summary?: string,
    beforeSnapshot?: Record<string, unknown>,
    afterSnapshot?: Record<string, unknown>,
  ): Promise<void> {
    const log = new this.changeLogModel({
      action,
      entityType,
      entityId,
      performedByEmployeeId: performedByEmployeeId
        ? new Types.ObjectId(performedByEmployeeId)
        : undefined,
      summary,
      beforeSnapshot,
      afterSnapshot,
    });

    await log.save();
  }
}
