import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsOptional, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'Nguyễn Minh Anh' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName!: string;

  @ApiPropertyOptional({ example: '0901234567' })
  @ValidateIf((o: RegisterDto) => !o.email || Boolean(o.phone))
  @IsString()
  @MinLength(9)
  @MaxLength(20)
  phone?: string;

  @ApiPropertyOptional({ example: 'minhanh@example.com' })
  @ValidateIf((o: RegisterDto) => !o.phone || Boolean(o.email))
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @ApiPropertyOptional({ example: 'Landmark 2' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  building?: string;

  @ApiPropertyOptional({ example: 'LM2-18.06' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  apartmentCode?: string;

  @ApiProperty({ minLength: 8, example: 'MatKhau@123' })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  deviceInfo?: string;
}

export class LoginDto {
  @ApiProperty({ example: '0901234567', description: 'Email or phone number' })
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  identifier!: string;

  @ApiProperty({ example: 'MatKhau@123' })
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  deviceInfo?: string;
}

export class RefreshTokenDto {
  @ApiProperty()
  @IsString()
  @MinLength(10)
  @MaxLength(512)
  refreshToken!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  deviceInfo?: string;
}

export class LogoutDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(512)
  refreshToken?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  allDevices?: boolean;
}
