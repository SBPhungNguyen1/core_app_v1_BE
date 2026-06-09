import { UserEntity } from 'src/common/entities/user.entity';
import { KeycloakTokenPayload } from 'src/modules/auth/auth.guard';

declare global {
  namespace Express {
    interface Request {
      user?: UserEntity; // 👈 Thêm thuộc tính user vào đây
      keycloak_token?: KeycloakTokenPayload; // 👈 Thêm thuộc tính keycloak_token vào đây
    }
  }
}
