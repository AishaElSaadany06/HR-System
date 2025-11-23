import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiQuery,
  ApiBody,
} from '@nestjs/swagger';
import { OrganizationStructureService } from './organization-structure.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';
import { CreatePositionDto } from './dto/create-position.dto';
import { UpdatePositionDto } from './dto/update-position.dto';
import { DelimitPositionDto } from './dto/delimit-position.dto';
import { SubmitChangeRequestDto } from './dto/submit-change-request.dto';
import { ApproveChangeRequestDto } from './dto/approve-change-request.dto';
import { GetHierarchyQueryDto } from './dto/get-hierarchy-query.dto';

@ApiTags('Organization Structure')
@Controller('organization-structure')
export class OrganizationStructureController {
  constructor(
    private readonly organizationStructureService: OrganizationStructureService,
  ) {}

  // ==================== DEPARTMENT ENDPOINTS ====================

  @Post('departments')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create department',
    description: 'REQ-OSM-01: System Admin can create departments. BR-5: Unique ID required. BR-30: Cost center required.',
  })
  @ApiBody({ type: CreateDepartmentDto })
  @ApiResponse({
    status: 201,
    description: 'Department created successfully',
  })
  @ApiResponse({ status: 409, description: 'Department with this ID or code already exists' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  async createDepartment(@Body() createDto: CreateDepartmentDto) {
    // TODO: Extract requesterId from auth context
    const requesterId = 'system-admin'; // Mock for now
    return this.organizationStructureService.createDepartment(
      createDto,
      requesterId,
    );
  }

  @Get('departments')
  @ApiOperation({
    summary: 'Get all departments',
    description: 'Retrieve all departments in the system',
  })
  @ApiResponse({
    status: 200,
    description: 'List of all departments',
  })
  async getAllDepartments() {
    return this.organizationStructureService.getAllDepartments();
  }

  @Get('departments/:id')
  @ApiOperation({
    summary: 'Get department by ID',
    description: 'Retrieve a specific department',
  })
  @ApiParam({ name: 'id', description: 'Department ID' })
  @ApiResponse({
    status: 200,
    description: 'Department found',
  })
  @ApiResponse({ status: 404, description: 'Department not found' })
  async getDepartment(@Param('id') id: string) {
    return this.organizationStructureService.getDepartment(id);
  }

  @Put('departments/:id')
  @ApiOperation({
    summary: 'Update department',
    description: 'REQ-OSM-02: System Admin can update departments (rename, change cost center, etc.)',
  })
  @ApiParam({ name: 'id', description: 'Department ID' })
  @ApiBody({ type: UpdateDepartmentDto })
  @ApiResponse({
    status: 200,
    description: 'Department updated successfully',
  })
  @ApiResponse({ status: 404, description: 'Department not found' })
  @ApiResponse({ status: 409, description: 'Conflict with existing department' })
  async updateDepartment(
    @Param('id') id: string,
    @Body() updateDto: UpdateDepartmentDto,
  ) {
    // TODO: Extract requesterId from auth context
    const requesterId = 'system-admin'; // Mock for now
    return this.organizationStructureService.updateDepartment(
      id,
      updateDto,
      requesterId,
    );
  }

  // ==================== POSITION ENDPOINTS ====================

  @Post('positions')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create position',
    description: 'REQ-OSM-01: System Admin can create positions. BR-10: JobKey, PayGrade, Dept ID required. BR-30: Cost center and reporting manager required.',
  })
  @ApiBody({ type: CreatePositionDto })
  @ApiResponse({
    status: 201,
    description: 'Position created successfully',
  })
  @ApiResponse({ status: 409, description: 'Position with this ID or code already exists' })
  @ApiResponse({ status: 400, description: 'Validation error or invalid references' })
  async createPosition(@Body() createDto: CreatePositionDto) {
    // TODO: Extract requesterId from auth context
    const requesterId = 'system-admin'; // Mock for now
    return this.organizationStructureService.createPosition(
      createDto,
      requesterId,
    );
  }

  @Get('positions')
  @ApiOperation({
    summary: 'Get all positions',
    description: 'Retrieve all positions in the system',
  })
  @ApiResponse({
    status: 200,
    description: 'List of all positions',
  })
  async getAllPositions() {
    return this.organizationStructureService.getAllPositions();
  }

  @Get('positions/:id')
  @ApiOperation({
    summary: 'Get position by ID',
    description: 'Retrieve a specific position',
  })
  @ApiParam({ name: 'id', description: 'Position ID' })
  @ApiResponse({
    status: 200,
    description: 'Position found',
  })
  @ApiResponse({ status: 404, description: 'Position not found' })
  async getPosition(@Param('id') id: string) {
    return this.organizationStructureService.getPosition(id);
  }

  @Put('positions/:id')
  @ApiOperation({
    summary: 'Update position',
    description: 'REQ-OSM-02: System Admin can update positions (rename, change reporting lines, pay grade, cost center, move between departments). REQ-OSM-09: Prevents circular reporting lines.',
  })
  @ApiParam({ name: 'id', description: 'Position ID' })
  @ApiBody({ type: UpdatePositionDto })
  @ApiResponse({
    status: 200,
    description: 'Position updated successfully',
  })
  @ApiResponse({ status: 404, description: 'Position not found' })
  @ApiResponse({ status: 400, description: 'Validation error or circular reporting detected' })
  async updatePosition(
    @Param('id') id: string,
    @Body() updateDto: UpdatePositionDto,
  ) {
    // TODO: Extract requesterId from auth context
    const requesterId = 'system-admin'; // Mock for now
    return this.organizationStructureService.updatePosition(
      id,
      updateDto,
      requesterId,
    );
  }

  @Patch('positions/:id/deactivate')
  @ApiOperation({
    summary: 'Deactivate position',
    description: 'REQ-OSM-05: Deactivate position. BR-12: Only works if position has no historical employee assignments.',
  })
  @ApiParam({ name: 'id', description: 'Position ID' })
  @ApiResponse({
    status: 200,
    description: 'Position deactivated successfully',
  })
  @ApiResponse({ status: 404, description: 'Position not found' })
  @ApiResponse({ status: 400, description: 'Position has historical assignments, use delimit instead' })
  async deactivatePosition(@Param('id') id: string) {
    // TODO: Extract requesterId from auth context
    const requesterId = 'system-admin'; // Mock for now
    return this.organizationStructureService.deactivatePosition(id, requesterId);
  }

  @Patch('positions/:id/delimit')
  @ApiOperation({
    summary: 'Delimit position',
    description: 'REQ-OSM-05: Delimit position with historical records. BR-12: For positions with employee history. BR-37: Requires effectiveEnd date.',
  })
  @ApiParam({ name: 'id', description: 'Position ID' })
  @ApiBody({ type: DelimitPositionDto })
  @ApiResponse({
    status: 200,
    description: 'Position delimited successfully',
  })
  @ApiResponse({ status: 404, description: 'Position not found' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  async delimitPosition(
    @Param('id') id: string,
    @Body() delimitDto: DelimitPositionDto,
  ) {
    // TODO: Extract requesterId from auth context
    const requesterId = 'system-admin'; // Mock for now
    return this.organizationStructureService.delimitPosition(
      id,
      delimitDto,
      requesterId,
    );
  }

  // ==================== HIERARCHY ENDPOINTS ====================

  @Get('hierarchy')
  @ApiOperation({
    summary: 'Get organizational hierarchy',
    description: 'REQ-SANV-01: Get full organizational hierarchy tree. REQ-SANV-02: Get subtree for manager. BR-24: Viewable as graphical chart. BR-41: Role-based access.',
  })
  @ApiQuery({ name: 'managerId', required: false, description: 'Manager ID to get subtree' })
  @ApiQuery({ name: 'positionId', required: false, description: 'Position ID to get subtree' })
  @ApiResponse({
    status: 200,
    description: 'Hierarchy tree returned',
  })
  async getHierarchy(@Query() query: GetHierarchyQueryDto) {
    if (query.managerId || query.positionId) {
      const id = query.managerId || query.positionId;
      return this.organizationStructureService.getSubtree(id!);
    }
    return this.organizationStructureService.getFullHierarchy();
  }

  @Get('hierarchy/subtree/:managerId')
  @ApiOperation({
    summary: 'Get subtree for manager',
    description: 'REQ-SANV-02: Get organizational subtree for a specific manager/position',
  })
  @ApiParam({ name: 'managerId', description: 'Manager/Position ID' })
  @ApiResponse({
    status: 200,
    description: 'Subtree returned',
  })
  @ApiResponse({ status: 404, description: 'Manager/Position not found' })
  async getSubtree(@Param('managerId') managerId: string) {
    return this.organizationStructureService.getSubtree(managerId);
  }

  // ==================== CHANGE REQUEST ENDPOINTS ====================

  @Post('change-requests')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Submit change request',
    description: 'REQ-OSM-03: Manager can submit requests for changes to reporting lines, positions, etc. BR-36: All changes must go through workflow approval.',
  })
  @ApiBody({ type: SubmitChangeRequestDto })
  @ApiResponse({
    status: 201,
    description: 'Change request submitted successfully',
  })
  @ApiResponse({ status: 400, description: 'Validation error or circular reporting detected' })
  @ApiResponse({ status: 404, description: 'Target entity or employee not found' })
  async submitChangeRequest(
    @Body() submitDto: SubmitChangeRequestDto,
    // TODO: Extract from auth context
    @Query('requestedBy') requestedBy: string = 'manager-001',
  ) {
    return this.organizationStructureService.submitChangeRequest(
      submitDto,
      requestedBy,
    );
  }

  @Get('change-requests')
  @ApiOperation({
    summary: 'Get all change requests',
    description: 'Retrieve all change requests',
  })
  @ApiResponse({
    status: 200,
    description: 'List of change requests',
  })
  async getAllChangeRequests() {
    return this.organizationStructureService.getAllChangeRequests();
  }

  @Get('change-requests/:id')
  @ApiOperation({
    summary: 'Get change request by ID',
    description: 'Retrieve a specific change request',
  })
  @ApiParam({ name: 'id', description: 'Change request ID' })
  @ApiResponse({
    status: 200,
    description: 'Change request found',
  })
  @ApiResponse({ status: 404, description: 'Change request not found' })
  async getChangeRequest(@Param('id') id: string) {
    return this.organizationStructureService.getChangeRequest(id);
  }

  @Post('change-requests/:id/approve')
  @ApiOperation({
    summary: 'Approve/Reject change request',
    description: 'REQ-OSM-04: System Admin can approve/reject manager requests. BR-36: Workflow approval required.',
  })
  @ApiParam({ name: 'id', description: 'Change request ID' })
  @ApiBody({ type: ApproveChangeRequestDto })
  @ApiResponse({
    status: 200,
    description: 'Change request approved/rejected and applied',
  })
  @ApiResponse({ status: 404, description: 'Change request not found' })
  @ApiResponse({ status: 400, description: 'Change request not in valid status for approval' })
  async approveChangeRequest(
    @Param('id') id: string,
    @Body() approveDto: ApproveChangeRequestDto,
    // TODO: Extract from auth context
    @Query('approverId') approverId: string = 'system-admin',
  ) {
    return this.organizationStructureService.approveChangeRequest(
      id,
      approveDto,
      approverId,
    );
  }
}
